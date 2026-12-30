package waengine

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime/debug"
	"strconv"
	"strings"
	"sync"
	"time"

	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/store/sqlstore"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	waLog "go.mau.fi/whatsmeow/util/log"
	"google.golang.org/protobuf/proto"
	_ "github.com/mattn/go-sqlite3"
)

var digitsOnlyRe = regexp.MustCompile(`[^0-9]+`)

type phoneInfo struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type statusResponse struct {
	Provider    string     `json:"provider"`
	Engine      string     `json:"engine"`
	Status      string     `json:"status"`
	QRString    string     `json:"qrString"`
	PairingCode string     `json:"pairingCode"`
	PhoneInfo   *phoneInfo `json:"phoneInfo"`
	LastError   string     `json:"lastError"`
}

type inboxMessage struct {
	Seq       int64  `json:"seq"`
	Phone     string `json:"phone"`
	JID       string `json:"jid"`
	Name      string `json:"name"`
	Body      string `json:"body"`
	MediaURL  string `json:"mediaUrl"`
	MediaType string `json:"mediaType"`
	Timestamp int64  `json:"timestamp"`
}

type engineManager struct {
	mu          sync.Mutex
	dataDir     string
	mediaDir    string
	port        int32
	server      *http.Server
	db          *sql.DB
	container   *sqlstore.Container
	client      *whatsmeow.Client
	status      string
	qrString    string
	pairingCode string
	phoneInfo   *phoneInfo
	lastError   string
	inbox       []inboxMessage
	nextSeq     int64
}

var (
	globalMu sync.Mutex
	mgr      *engineManager
)

func ensureAndroidDNS() {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if _, err := net.DefaultResolver.LookupHost(ctx, "web.whatsapp.com"); err == nil {
		return
	}
	net.DefaultResolver = &net.Resolver{
		PreferGo: true,
		Dial: func(ctx context.Context, network, address string) (net.Conn, error) {
			d := net.Dialer{Timeout: 4 * time.Second}
			conn, err := d.DialContext(ctx, "udp", "8.8.8.8:53")
			if err != nil {
				return d.DialContext(ctx, "udp", "1.1.1.1:53")
			}
			return conn, nil
		},
	}
}

// StartServer starts the embedded local WhatsApp Multi-Device HTTP engine inside Android.
// Returns "" on success, or an error string if binding failed.
func StartServer(dataDir string, port int32) string {
	globalMu.Lock()
	defer globalMu.Unlock()

	if mgr != nil && mgr.server != nil {
		return ""
	}
	if port <= 0 {
		port = 18456
	}
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return fmt.Sprintf("mkdir dataDir failed: %v", err)
	}
	_ = os.Setenv("TMPDIR", dataDir)
	mediaDir := filepath.Join(dataDir, "media")
	_ = os.MkdirAll(mediaDir, 0o755)

	m := &engineManager{
		dataDir:  dataDir,
		mediaDir: mediaDir,
		port:     port,
		status:   "disconnected",
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/wa/health", m.withCORS(m.handleHealth))
	mux.HandleFunc("/wa/status", m.withCORS(m.handleStatus))
	mux.HandleFunc("/wa/pairing-code", m.withCORS(m.handlePairingCode))
	mux.HandleFunc("/wa/connect", m.withCORS(m.handleConnectQR))
	mux.HandleFunc("/wa/disconnect", m.withCORS(m.handleDisconnect))
	mux.HandleFunc("/wa/send", m.withCORS(m.handleSend))
	mux.HandleFunc("/wa/inbox", m.withCORS(m.handleInbox))
	mux.HandleFunc("/wa/media/", m.withCORS(m.handleMedia))

	addr := fmt.Sprintf("127.0.0.1:%d", port)
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return fmt.Sprintf("listen %s failed: %v", addr, err)
	}

	srv := &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}
	m.server = srv
	mgr = m

	go func() {
		ensureAndroidDNS()
		_ = m.tryResumeExistingSession()
	}()

	go func() {
		_ = srv.Serve(ln)
	}()

	return ""
}

// StopServer stops the embedded HTTP engine and WhatsApp socket cleanly.
func StopServer() {
	globalMu.Lock()
	defer globalMu.Unlock()
	if mgr == nil {
		return
	}
	mgr.closeClient(false)
	if mgr.server != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = mgr.server.Shutdown(ctx)
		mgr.server = nil
	}
	mgr = nil
}

func (m *engineManager) withCORS(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				writeJSON(w, http.StatusInternalServerError, map[string]any{
					"error": fmt.Sprintf("engine panic: %v", rec),
					"stack": string(debug.Stack()),
				})
			}
		}()
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next(w, r)
	}
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func (m *engineManager) statusSnapshot() statusResponse {
	m.mu.Lock()
	defer m.mu.Unlock()
	var pi *phoneInfo
	if m.phoneInfo != nil {
		cp := *m.phoneInfo
		pi = &cp
	}
	return statusResponse{
		Provider:    "baileys",
		Engine:      "whatsmeow-native",
		Status:      m.status,
		QRString:    m.qrString,
		PairingCode: m.pairingCode,
		PhoneInfo:   pi,
		LastError:   m.lastError,
	}
}

func (m *engineManager) openClientLocked() (*whatsmeow.Client, error) {
	if m.client != nil {
		return m.client, nil
	}
	dbPath := filepath.Join(m.dataDir, "whatsmeow.db")
	dsn := "file:" + dbPath + "?_foreign_keys=on&_journal_mode=WAL&_busy_timeout=5000&_temp_store=MEMORY"
	rawDB, err := sql.Open("sqlite3", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite failed: %w", err)
	}
	rawDB.SetMaxOpenConns(1)

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	container := sqlstore.NewWithDB(rawDB, "sqlite3", waLog.Noop)
	if err := container.Upgrade(ctx); err != nil {
		_ = rawDB.Close()
		return nil, fmt.Errorf("upgrade sqlstore failed: %w", err)
	}

	deviceStore, err := container.GetFirstDevice(ctx)
	if err != nil {
		_ = rawDB.Close()
		return nil, fmt.Errorf("get device failed: %w", err)
	}

	cli := whatsmeow.NewClient(deviceStore, waLog.Noop)
	cli.AddEventHandler(m.handleEvent)

	m.db = rawDB
	m.container = container
	m.client = cli
	return cli, nil
}

func (m *engineManager) closeClient(clearAuth bool) {
	m.mu.Lock()
	cli := m.client
	rawDB := m.db
	m.client = nil
	m.container = nil
	m.db = nil
	m.status = "disconnected"
	m.qrString = ""
	m.pairingCode = ""
	m.phoneInfo = nil
	if clearAuth {
		m.lastError = ""
	}
	dataDir := m.dataDir
	m.mu.Unlock()

	if cli != nil {
		if clearAuth && cli.Store != nil && cli.Store.ID != nil {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			_ = cli.Logout(ctx)
			cancel()
		}
		cli.Disconnect()
	}
	if rawDB != nil {
		_ = rawDB.Close()
	}
	if clearAuth {
		for _, suffix := range []string{"", "-wal", "-shm"} {
			_ = os.Remove(filepath.Join(dataDir, "whatsmeow.db"+suffix))
		}
	}
}

func (m *engineManager) tryResumeExistingSession() error {
	dbPath := filepath.Join(m.dataDir, "whatsmeow.db")
	if _, err := os.Stat(dbPath); err != nil {
		return nil
	}
	m.mu.Lock()
	cli, err := m.openClientLocked()
	if err != nil {
		m.mu.Unlock()
		return err
	}
	hasSession := cli.Store != nil && cli.Store.ID != nil
	if hasSession {
		m.status = "connecting"
	}
	m.mu.Unlock()

	if !hasSession {
		return nil
	}
	if err := cli.Connect(); err != nil {
		m.mu.Lock()
		m.status = "disconnected"
		m.lastError = err.Error()
		m.mu.Unlock()
		return err
	}
	return nil
}

func (m *engineManager) handleEvent(evt any) {
	switch v := evt.(type) {
	case *events.PairSuccess:
		m.mu.Lock()
		m.status = "connected"
		m.qrString = ""
		m.pairingCode = ""
		m.lastError = ""
		name := v.BusinessName
		if name == "" {
			name = "واتساب الأعمال"
		}
		m.phoneInfo = &phoneInfo{ID: v.ID.User, Name: name}
		m.mu.Unlock()

	case *events.Connected:
		m.mu.Lock()
		m.status = "connected"
		m.qrString = ""
		m.pairingCode = ""
		m.lastError = ""
		if m.client != nil && m.client.Store != nil && m.client.Store.ID != nil {
			name := m.client.Store.PushName
			if name == "" {
				name = m.client.Store.BusinessName
			}
			if name == "" {
				name = "واتساب الأعمال"
			}
			m.phoneInfo = &phoneInfo{
				ID:   m.client.Store.ID.User,
				Name: name,
			}
		}
		m.mu.Unlock()

	case *events.LoggedOut:
		m.closeClient(true)
		m.mu.Lock()
		m.lastError = "تم تسجيل الخروج من واتساب. يرجى إعادة الربط مجدداً."
		m.mu.Unlock()

	case *events.Message:
		if v == nil || v.Message == nil {
			return
		}
		if v.Info.IsFromMe || v.Info.IsGroup {
			return
		}
		chatStr := v.Info.Chat.ToNonAD().String()
		if chatStr == "" || strings.HasSuffix(chatStr, "@g.us") || chatStr == "status@broadcast" {
			return
		}

		body := strings.TrimSpace(v.Message.GetConversation())
		if body == "" && v.Message.GetExtendedTextMessage() != nil {
			body = strings.TrimSpace(v.Message.GetExtendedTextMessage().GetText())
		}

		mediaURL := ""
		mediaType := "text"

		if img := v.Message.GetImageMessage(); img != nil {
			mediaType = "image"
			if body == "" {
				body = strings.TrimSpace(img.GetCaption())
			}
			m.mu.Lock()
			cli := m.client
			mediaDir := m.mediaDir
			port := m.port
			m.mu.Unlock()
			if cli != nil {
				ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
				data, err := cli.Download(ctx, img)
				cancel()
				if err == nil && len(data) > 0 {
					ext := ".jpg"
					if strings.Contains(strings.ToLower(img.GetMimetype()), "png") {
						ext = ".png"
					}
					fname := fmt.Sprintf("wa_%d%s", time.Now().UnixNano(), ext)
					if writeErr := os.WriteFile(filepath.Join(mediaDir, fname), data, 0o644); writeErr == nil {
						mediaURL = fmt.Sprintf("http://127.0.0.1:%d/wa/media/%s", port, fname)
					}
				}
			}
		} else if vid := v.Message.GetVideoMessage(); vid != nil {
			mediaType = "video"
			if body == "" {
				body = strings.TrimSpace(vid.GetCaption())
			}
		} else if v.Message.GetAudioMessage() != nil {
			mediaType = "audio"
			if body == "" {
				body = "[رسالة صوتية]"
			}
		}

		if body == "" && mediaURL == "" {
			return
		}

		phone := v.Info.Chat.User
		if phone == "" {
			phone = v.Info.Sender.User
		}
		name := strings.TrimSpace(v.Info.PushName)
		if name == "" {
			name = phone
		}

		m.mu.Lock()
		m.nextSeq++
		m.inbox = append(m.inbox, inboxMessage{
			Seq:       m.nextSeq,
			Phone:     phone,
			JID:       chatStr,
			Name:      name,
			Body:      body,
			MediaURL:  mediaURL,
			MediaType: mediaType,
			Timestamp: v.Info.Timestamp.UnixMilli(),
		})
		if len(m.inbox) > 250 {
			m.inbox = m.inbox[len(m.inbox)-250:]
		}
		m.mu.Unlock()
	}
}

func (m *engineManager) handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"engine": "whatsmeow-native",
	})
}

func (m *engineManager) handleStatus(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, m.statusSnapshot())
}

func formatPairCode(code string) string {
	clean := strings.ReplaceAll(strings.TrimSpace(code), "-", "")
	if len(clean) == 8 {
		return clean[:4] + "-" + clean[4:]
	}
	return code
}

func (m *engineManager) handlePairingCode(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
	var req struct {
		Phone string `json:"phone"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)
	cleanPhone := digitsOnlyRe.ReplaceAllString(req.Phone, "")
	cleanPhone = strings.TrimLeft(cleanPhone, "0")
	if len(cleanPhone) < 9 {
		writeJSON(w, http.StatusBadRequest, map[string]string{
			"error": "يرجى إدخال رقم واتساب الأعمال كاملاً مع رمز الدولة بدون علامة + أو أصفار في البداية (مثلاً 967771234567)",
		})
		return
	}

	ensureAndroidDNS()

	// Fresh unregistered session for reliable pairing code generation
	m.closeClient(true)

	m.mu.Lock()
	m.status = "connecting"
	m.lastError = ""
	m.qrString = ""
	m.pairingCode = ""
	cli, err := m.openClientLocked()
	m.mu.Unlock()
	if err != nil {
		m.mu.Lock()
		m.status = "disconnected"
		m.lastError = "تعذر تهيئة محرك واتساب: " + err.Error()
		m.mu.Unlock()
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": m.lastError})
		return
	}

	qrChan, err := cli.GetQRChannel(context.Background())
	if err != nil {
		m.mu.Lock()
		m.status = "disconnected"
		m.lastError = "تعذر فتح قناة الربط: " + err.Error()
		m.mu.Unlock()
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": m.lastError})
		return
	}

	if err := cli.Connect(); err != nil {
		m.mu.Lock()
		m.status = "disconnected"
		m.lastError = "تعذر الاتصال بخوادم واتساب — تأكد من توفر الإنترنت: " + err.Error()
		m.mu.Unlock()
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": m.lastError})
		return
	}

	// Wait for the initial QR handshake signal (guarantees WebSocket is ready for PairPhone)
	ready := false
	select {
	case evt, ok := <-qrChan:
		if ok && evt.Event == whatsmeow.QRChannelEventCode {
			ready = true
		} else if ok && evt.Event == whatsmeow.QRChannelEventError && evt.Error != nil {
			m.mu.Lock()
			m.status = "disconnected"
			m.lastError = "تعذر بدء جلسة الربط: " + evt.Error.Error()
			m.mu.Unlock()
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": m.lastError})
			return
		}
	case <-time.After(15 * time.Second):
	}

	// Drain remaining QR events in background so channel never blocks during pairing
	go func() {
		for evt := range qrChan {
			if evt.Event == "success" {
				return
			}
			if evt.Event == "timeout" {
				m.mu.Lock()
				if m.status == "pairing_code_ready" {
					m.status = "disconnected"
					m.pairingCode = ""
					m.lastError = "انتهت صلاحية كود الربط. اضغط «إصدار كود الربط» للحصول على كود جديد."
				}
				m.mu.Unlock()
				return
			}
		}
	}()

	if !ready {
		time.Sleep(1500 * time.Millisecond)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	code, err := cli.PairPhone(ctx, cleanPhone, true, whatsmeow.PairClientChrome, "Chrome (Linux)")
	if err != nil {
		m.mu.Lock()
		m.status = "disconnected"
		m.lastError = "تعذر إصدار كود الربط من واتساب: " + err.Error()
		m.mu.Unlock()
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": m.lastError})
		return
	}

	formatted := formatPairCode(code)
	m.mu.Lock()
	m.pairingCode = formatted
	m.qrString = ""
	m.status = "pairing_code_ready"
	m.lastError = ""
	m.mu.Unlock()

	writeJSON(w, http.StatusOK, m.statusSnapshot())
}

func (m *engineManager) handleConnectQR(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
	ensureAndroidDNS()

	m.mu.Lock()
	if m.status == "connected" && m.client != nil && m.client.IsConnected() {
		m.mu.Unlock()
		writeJSON(w, http.StatusOK, m.statusSnapshot())
		return
	}
	m.mu.Unlock()

	m.closeClient(true)

	m.mu.Lock()
	m.status = "connecting"
	m.lastError = ""
	m.qrString = ""
	m.pairingCode = ""
	cli, err := m.openClientLocked()
	m.mu.Unlock()
	if err != nil {
		m.mu.Lock()
		m.status = "disconnected"
		m.lastError = err.Error()
		m.mu.Unlock()
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	qrChan, err := cli.GetQRChannel(context.Background())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if err := cli.Connect(); err != nil {
		m.mu.Lock()
		m.status = "disconnected"
		m.lastError = "تعذر الاتصال بخوادم واتساب: " + err.Error()
		m.mu.Unlock()
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": m.lastError})
		return
	}

	firstReady := make(chan struct{}, 1)
	go func() {
		sentFirst := false
		for evt := range qrChan {
			switch evt.Event {
			case whatsmeow.QRChannelEventCode:
				m.mu.Lock()
				m.qrString = evt.Code
				m.pairingCode = ""
				m.status = "qr_ready"
				m.lastError = ""
				m.mu.Unlock()
				if !sentFirst {
					sentFirst = true
					select {
					case firstReady <- struct{}{}:
					default:
					}
				}
			case "success":
				return
			case "timeout":
				m.mu.Lock()
				if m.status == "qr_ready" {
					m.status = "disconnected"
					m.qrString = ""
					m.lastError = "انتهت صلاحية رمز QR. اضغط لتوليد رمز جديد."
				}
				m.mu.Unlock()
				return
			case whatsmeow.QRChannelEventError:
				m.mu.Lock()
				m.status = "disconnected"
				if evt.Error != nil {
					m.lastError = evt.Error.Error()
				}
				m.mu.Unlock()
				if !sentFirst {
					sentFirst = true
					select {
					case firstReady <- struct{}{}:
					default:
					}
				}
				return
			}
		}
	}()

	select {
	case <-firstReady:
	case <-time.After(12 * time.Second):
	}
	writeJSON(w, http.StatusOK, m.statusSnapshot())
}

func (m *engineManager) handleDisconnect(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
	var req struct {
		ClearAuth bool `json:"clearAuth"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)
	m.closeClient(req.ClearAuth)
	writeJSON(w, http.StatusOK, m.statusSnapshot())
}

func (m *engineManager) handleSend(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
	var req struct {
		Phone string `json:"phone"`
		JID   string `json:"jid"`
		Text  string `json:"text"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)
	text := strings.TrimSpace(req.Text)
	if text == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"delivered": false, "error": "empty text"})
		return
	}

	m.mu.Lock()
	cli := m.client
	connected := m.status == "connected" && cli != nil && cli.IsConnected()
	m.mu.Unlock()

	if !connected {
		writeJSON(w, http.StatusOK, map[string]any{"delivered": false, "channel": "not_connected"})
		return
	}

	var target types.JID
	var err error
	if strings.Contains(req.JID, "@") {
		target, err = types.ParseJID(req.JID)
	}
	if err != nil || target.User == "" {
		clean := digitsOnlyRe.ReplaceAllString(req.Phone, "")
		if len(clean) < 7 {
			writeJSON(w, http.StatusBadRequest, map[string]any{"delivered": false, "error": "invalid phone"})
			return
		}
		target = types.NewJID(clean, types.DefaultUserServer)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	resp, err := cli.SendMessage(ctx, target, &waE2E.Message{
		Conversation: proto.String(text),
	})
	if err != nil {
		writeJSON(w, http.StatusOK, map[string]any{"delivered": false, "channel": "error", "error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"delivered": true,
		"channel":   "whatsmeow",
		"id":        resp.ID,
	})
}

func (m *engineManager) handleInbox(w http.ResponseWriter, r *http.Request) {
	since, _ := strconv.ParseInt(r.URL.Query().Get("since"), 10, 64)
	m.mu.Lock()
	var out []inboxMessage
	for _, msg := range m.inbox {
		if msg.Seq > since {
			out = append(out, msg)
		}
	}
	m.mu.Unlock()
	if out == nil {
		out = []inboxMessage{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"messages": out})
}

func (m *engineManager) handleMedia(w http.ResponseWriter, r *http.Request) {
	name := filepath.Base(strings.TrimPrefix(r.URL.Path, "/wa/media/"))
	if name == "" || name == "." || name == "/" {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, filepath.Join(m.mediaDir, name))
}
