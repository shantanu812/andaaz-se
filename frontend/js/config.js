// Switch API_BASE_URL between local FastAPI and deployed AWS Lambda Function URL.
window.ANDAAZ_CONFIG = {
  API_BASE_URL:
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
      ? "http://localhost:8000"
      : "https://jxk3sv5gwp3qgatcavtlw7zs340suiwt.lambda-url.ap-south-1.on.aws",
};
