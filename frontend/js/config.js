// Switch API_BASE_URL between local FastAPI and deployed AWS App Runner URL.
window.ANDAAZ_CONFIG = {
  API_BASE_URL:
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
      ? "http://localhost:8000"
      : "https://your-app-runner-url.awsapprunner.com",
};
