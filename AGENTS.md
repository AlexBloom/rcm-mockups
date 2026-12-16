# RCM Mockups

- Run `npm run check` before publishing. The site is static. Preserve relative assets so Pages works below the repository path.
- Treat all existing localhost listeners as owned by other sessions. Check the intended port with `lsof -nP -iTCP:<port> -sTCP:LISTEN` before launch. Pick a different free port if occupied and bind to 127.0.0.1.
- Keep raw catalog documents, production patterns, logos uploaded by customers and project artwork out of Git.
- Publish previews from `main` only when requested. Develop on `dev`. The Wix integration is managed separately.
