# JBrowser

**JBrowser** is an independent web browser project designed to provide a modern browsing experience, with a dedicated backend infrastructure.

This repository contains the browser application and its backend services in a single codebase.

## 📁 Project Structure

```text
JBrowser/
├── nevegador/    # Browser application
├── bakend/       # Backend services
└── README.md
```

### Components

- **nevegador:** Main browser application, responsible for the user interface and browsing experience.
- **bakend:** Quarkus backend, listening on port `9013` by default and published at `https://jbrowser.jakdev.com` behind the production HTTPS proxy.

## 🚀 Project Goals

- Develop an independent browser application.
- Maintain a modern and user-friendly browsing experience.
- Provide backend infrastructure for browser-related services.
- Support multiplatform builds and releases.
- Improve the project continuously through new versions and updates.

## 📦 Releases

Official releases and compiled versions of JBrowser are published through GitHub Releases.

**Downloads:**  
https://github.com/Jhack42/JBrowser/releases

## 🛠️ Development

Clone the repository:

```bash
git clone https://github.com/Jhack42/JBrowser.git
cd JBrowser
```

The repository contains two independent project directories:

```text
nevegador/
bakend/
```

Each component may have its own development and build requirements.

Refer to the configuration files inside each directory for the corresponding setup instructions.

## 🔄 Updates and Releases

JBrowser uses versioned releases to distribute new builds.

Release versions follow a tag-based workflow:

```bash
git add .
git commit -m "your commit message"
git push origin main

git tag v1.0.0
git push origin v1.0.0
```

Build and release automation is managed through the repository's CI/CD workflows.

## 🤝 Contributions

Contributions, bug reports and suggestions are welcome.

Please use GitHub Issues to report problems or propose improvements.

## 📄 License

The license for this project has not yet been specified.

---

**JBrowser** — An independent browser project.

GitHub: https://github.com/Jhack42/JBrowser