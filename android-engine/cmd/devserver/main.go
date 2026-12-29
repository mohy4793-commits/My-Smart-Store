// Local desktop harness for the embedded Android WhatsApp engine.
// Lets developers (and CI) run the exact same engine used inside the APK on any PC:
//
//   cd android-engine && go run ./cmd/devserver -data ./.devdata -port 18456
package main

import (
	"flag"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"mysmartstore/waengine"
)

func main() {
	dataDir := flag.String("data", "./.devdata", "engine data directory")
	port := flag.Int("port", 18456, "local HTTP port")
	flag.Parse()

	if errMsg := waengine.StartServer(*dataDir, int32(*port)); errMsg != "" {
		fmt.Fprintln(os.Stderr, "engine failed:", errMsg)
		os.Exit(1)
	}
	fmt.Printf("waengine dev server listening on http://127.0.0.1:%d\n", *port)

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, os.Interrupt, syscall.SIGTERM)
	<-sig
	waengine.StopServer()
}
