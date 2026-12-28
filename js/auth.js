const AUTH_STORAGE_KEY = "authToken_v2";

function obterDeviceId() {
  let deviceId = localStorage.getItem("device_id");
  if (deviceId) return deviceId;

  if (window.crypto?.randomUUID) {
    deviceId = window.crypto.randomUUID();
  } else {
    deviceId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
  localStorage.setItem("device_id", deviceId);
  return deviceId;
}

function salvarSessao(authResponse) {
  const { token, user } = authResponse;

  if (!token || !user) return;

  // Guarda o token para chamadas autenticadas
  localStorage.setItem(AUTH_STORAGE_KEY, token);
  localStorage.setItem("usuarioId", String(user.id || ""));
  localStorage.setItem("device_id", obterDeviceId());
  localStorage.setItem("versao_sessao", String(user.sessionVersion || 1));

  // Mantém o mesmo formato que o sistema já usa hoje:
  // usuarioLogado = username
  // perfilUsuario = role (ADMIN | SUPERVISOR | OPERADOR 2 | OPERADOR | IMPORTACAO | CADASTRO_NIL)
  localStorage.setItem("usuarioLogado", user.username);
  localStorage.setItem("perfilUsuario", String(user.role || "OPERADOR").trim().toUpperCase());
}

function limparSessao() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem("authToken");
  localStorage.removeItem("usuarioId");
  localStorage.removeItem("versao_sessao");
  localStorage.removeItem("usuarioLogado");
  localStorage.removeItem("perfilUsuario");
}

function obterToken() {
  return localStorage.getItem(AUTH_STORAGE_KEY);
}

function obterUsuarioId() {
  return localStorage.getItem("usuarioId");
}

function obterVersaoSessao() {
  return Number(localStorage.getItem("versao_sessao") || 1);
}

async function login(username, password) {
  const resp = await window.apiClient.login({
    username,
    password,
    device_id: obterDeviceId(),
  });
  salvarSessao(resp);
  return resp.user;
}

async function logoutBackend() {
  try {
    await window.apiClient.logout();
  } catch (err) {
    console.error("Erro ao encerrar sessão no backend:", err);
  }
  limparSessao();
}

window.Auth = {
  login,
  logout: logoutBackend,
  obterToken,
  obterUsuarioId,
  obterVersaoSessao,
  obterDeviceId,
};

