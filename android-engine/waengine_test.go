package waengine

import (
	"bytes"
	"encoding/json"
	"net/http"
	"testing"
)

func TestEngineHealthAndConnectQR(t *testing.T) {
	dir := t.TempDir()
	if errMsg := StartServer(dir, 18459); errMsg != "" {
		t.Fatalf("StartServer failed: %s", errMsg)
	}
	defer StopServer()

	resp, err := http.Get("http://127.0.0.1:18459/wa/health")
	if err != nil {
		t.Fatalf("health GET failed: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Fatalf("expected 200, got %d", resp.StatusCode)
	}

	cResp, err := http.Post("http://127.0.0.1:18459/wa/connect", "application/json", bytes.NewBufferString("{}"))
	if err != nil {
		t.Fatalf("connect POST failed: %v", err)
	}
	defer cResp.Body.Close()
	var body map[string]any
	_ = json.NewDecoder(cResp.Body).Decode(&body)
	t.Logf("connect status=%d body=%+v", cResp.StatusCode, body)
	if cResp.StatusCode != 200 {
		t.Fatalf("expected 200 from /wa/connect, got %d: %+v", cResp.StatusCode, body)
	}
	if body["status"] != "qr_ready" {
		t.Fatalf("expected qr_ready, got %v (lastError=%v)", body["status"], body["lastError"])
	}
}
