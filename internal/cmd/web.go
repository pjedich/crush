package cmd

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/spf13/cobra"
	"github.com/charmbracelet/crush/internal/webui"
)

var webCmd = &cobra.Command{
	Use:   "web",
	Short: "Start the web interface",
	Long:  `Start the web interface for Crush, providing a browser-based chat interface.`,
	Example: `
# Start web interface on default port 8080
crush web

# Start web interface on custom port
crush web --port 3000
  `,
	RunE: func(cmd *cobra.Command, args []string) error {
		port, _ := cmd.Flags().GetInt("port")

		app, err := setupApp(cmd)
		if err != nil {
			return err
		}
		defer app.Shutdown()

		if !app.Config().IsConfigured() {
			slog.Warn("No providers configured - WebUI will run in demo mode")
		}

		ctx, cancel := context.WithCancel(cmd.Context())
		defer cancel()

		// Handle graceful shutdown
		sigChan := make(chan os.Signal, 1)
		signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
		
		go func() {
			<-sigChan
			slog.Info("Received shutdown signal")
			cancel()
		}()

		server := webui.NewServer(app)
		
		slog.Info("Web interface starting", "url", fmt.Sprintf("http://localhost:%d", port))
		fmt.Printf("🌐 Web interface available at: http://localhost:%d\n", port)
		
		err = server.Start(ctx, port)
		if err != nil && err.Error() != "http: Server closed" {
			return fmt.Errorf("web server error: %w", err)
		}

		slog.Info("Web interface stopped")
		return nil
	},
}

func init() {
	webCmd.Flags().IntP("port", "p", 8080, "Port to run the web interface on")
}