// ================= VARIÁVEIS GLOBAIS PARA GRÁFICOS =================
let chartsInstances = {
    chartDia: null,
    chartSemana: null,
    chartMes: null,
    chartDoca: null,
    chartResponsaveis: null,
    chartTransportadoras: null
};

function destruirGraficosAntigos() {
    Object.keys(chartsInstances).forEach(key => {
        if (chartsInstances[key]) {
            chartsInstances[key].destroy();
            chartsInstances[key] = null;
        }
    });
}

// ================= INICIALIZAÇÃO =================
document.addEventListener("DOMContentLoaded", async function () {
    await verificarLogin();

    const paginaAtual = window.location.pathname.split("/").pop();
    const usuarioLogado = localStorage.getItem("usuarioLogado");

    if (!usuarioLogado && paginaAtual !== "login.html") return;

    if (window.DB?.init) {
        await window.DB.init();
    }

    if (
        usuarioLogado &&
        localStorage.getItem('authToken_v2') &&
        paginaAtual !== 'login.html'
    ) {
        iniciarHeartbeatSessao();
    }

    inicializarPagina();
});
// ================= VERIFICAR LOGIN =================
async function verificarLogin() {
    const usuarioLogado = localStorage.getItem('usuarioLogado');
    const tokenSessao = localStorage.getItem('authToken_v2');
    const paginaAtual = window.location.pathname.split('/').pop();

    if (paginaAtual === 'login.html') {
        exibirAvisoSessaoEncerrada();
    }

    if (!tokenSessao) {
        localStorage.removeItem('usuarioLogado');
        localStorage.removeItem('perfilUsuario');
    }

    if (tokenSessao) {
        try {
            const currentUser = await window.apiClient.me(tokenSessao);
            const savedSessionVersion = Number(localStorage.getItem('versao_sessao') || 1);
            if (Number(currentUser.sessionVersion) !== savedSessionVersion) {
                encerrarSessaoRemota();
                return;
            }
            localStorage.setItem('versao_sessao', String(currentUser.sessionVersion));
        } catch {
            encerrarSessaoRemota();
            return;
        }
    }

    // Se não está logado e não está na página de login, redireciona
    if ((!usuarioLogado || !tokenSessao) && paginaAtual !== 'login.html') {
        window.location.href = 'login.html';
        return;
    }

    // Se está logado e está na página de login, redireciona para dashboard
    if (usuarioLogado && tokenSessao && paginaAtual === 'login.html') {
        const perfil = obterPerfilUsuario();
        if (perfil === 'OPERADOR') {
            window.location.href = 'dashboard-operador.html';
        } else if (perfil === 'IMPORTACAO') {
            window.location.href = 'previsao.html';
        } else if (perfil === 'CADASTRO_NIL') {
            window.location.href = 'cadastro.html';
        } else if (perfil === 'VISUALIZADOR') {
            window.location.href = 'nil.html';
        } else if (perfil === 'OPERADOR 2') {
            window.location.href = 'index.html';
        } else if (perfil === 'SUPERVISOR') {
            window.location.href = 'index.html';
        } else {
            window.location.href = 'index.html';
        }
        return;
    }

    // Verificar permissão de acesso à página
    if (usuarioLogado && tokenSessao && paginaAtual !== 'login.html') {
        verificarPerfil(paginaAtual);
        renderizarMenuLateral();

        if (paginaAtual === 'dashboard-operador.html' && isUsuarioIsabelaRocha()) {
            document.body.classList.add('isabela-dashboard');
        }
    }

    // Exibir nome do usuário nas páginas internas
    if (usuarioLogado && paginaAtual !== 'login.html') {
        const nomeUsuarioElement = document.getElementById('nomeUsuario');
        if (nomeUsuarioElement) {
            nomeUsuarioElement.textContent = usuarioLogado;
        }
    }
}

function encerrarSessaoRemota() {
    localStorage.removeItem('authToken_v2');
    localStorage.removeItem('authToken');
    localStorage.removeItem('usuarioLogado');
    localStorage.removeItem('perfilUsuario');
    localStorage.removeItem('usuarioId');
    localStorage.removeItem('versao_sessao');
    sessionStorage.setItem(
        'sessionEndedMessage',
        'Sua sessão foi encerrada porque a senha foi alterada ou o usuário foi desativado/excluído.'
    );
    window.location.href = 'login.html';
}

function exibirAvisoSessaoEncerrada() {
    const message = sessionStorage.getItem('sessionEndedMessage');
    if (!message) return;
    sessionStorage.removeItem('sessionEndedMessage');
    alert(message);
}

function obterDeviceIdSessao() {
    let deviceId = localStorage.getItem('device_id');
    if (deviceId) return deviceId;

    if (window.crypto?.randomUUID) {
        deviceId = window.crypto.randomUUID();
    } else {
        deviceId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    localStorage.setItem('device_id', deviceId);
    return deviceId;
}

function iniciarHeartbeatSessao() {
    if (!window.apiClient?.heartbeatSession) return;

    const enviarHeartbeat = async () => {
        const token = localStorage.getItem('authToken_v2');
        const deviceId = obterDeviceIdSessao();
        if (!token || !deviceId) return;

        try {
            await window.apiClient.heartbeatSession(token, {
                device_id: deviceId,
                pagina_atual: window.location.pathname.split('/').pop() || 'index.html',
            });
        } catch (err) {
            console.error('Erro no heartbeat da sessão:', err);
            if (
                err.message.includes('Sessão') ||
                err.message.includes('Token') ||
                err.message.includes('autorização')
            ) {
                encerrarSessaoRemota();
            }
        }
    };

    enviarHeartbeat();
    window.heartbeatSessaoInterval = window.setInterval(enviarHeartbeat, 30000);
    window.addEventListener('beforeunload', () => {
        window.clearInterval(window.heartbeatSessaoInterval);
    });
}

// ================= PERFIL USUÁRIO =================
function obterPerfilUsuario() {
    return String(localStorage.getItem('perfilUsuario') || '').trim().toUpperCase();
}

// ================= VERIFICAR PERFIL =================
function verificarPerfil(paginaAtual) {
    const perfil = obterPerfilUsuario();

    const paginasOperador = ['dashboard-operador.html', 'cadastro.html', 'cadastro-aereo.html', 'previsao.html'];
    const paginasImportacao = ['previsao.html', 'historico.html'];
    const paginasCadastroNil = ['cadastro.html', 'cadastro-aereo.html', 'historico.html', 'nil.html', 'historicoNIL.html'];
    const paginasAdmin = ['index.html', 'cadastro.html', 'cadastro-aereo.html', 'historico.html', 'nil.html', 'previsao.html', 'historicoNIL.html', 'admin-usuarios.html'];
    const paginasOperador2 = ['index.html', 'cadastro.html', 'historico.html', 'previsao.html'];
    const paginasSupervisor = ['index.html', 'historico.html'];
    const paginasVisualizador = ['nil.html', 'historicoNIL.html', 'historico.html'];

    if (perfil === 'OPERADOR' && !paginasOperador.includes(paginaAtual)) {
        window.location.href = 'dashboard-operador.html';
        return;
    }

    if (perfil === 'IMPORTACAO' && !paginasImportacao.includes(paginaAtual)) {
        window.location.href = 'previsao.html';
        return;
    }

    if (perfil === 'CADASTRO_NIL' && !paginasCadastroNil.includes(paginaAtual)) {
        window.location.href = 'cadastro.html';
        return;
    }

    if (perfil === 'VISUALIZADOR' && !paginasVisualizador.includes(paginaAtual)) {
        window.location.href = 'nil.html';
        return;
    }

    if (perfil === 'ADMIN') {
        if (paginaAtual === 'dashboard-operador.html') {
            window.location.href = 'index.html';
        }
        return;
    }

    if (perfil === 'OPERADOR 2') {
        if (!paginasOperador2.includes(paginaAtual)) {
            window.location.href = 'index.html';
        }
        return;
    }

    if (perfil === 'SUPERVISOR') {
        if (!paginasSupervisor.includes(paginaAtual)) {
            window.location.href = 'index.html';
        }
        return;
    }

    if (!paginasAdmin.includes(paginaAtual) && perfil !== 'OPERADOR' && perfil !== 'IMPORTACAO' && perfil !== 'CADASTRO_NIL' && perfil !== 'VISUALIZADOR') {
        window.location.href = 'login.html';
    }
}

// ================= RENDERIZAR MENU LATERAL =================
function renderizarMenuLateral() {
    const perfil = obterPerfilUsuario();
    const sidebarMenu = document.querySelector('.sidebar-menu');

    if (!sidebarMenu) return;

    const paginaAtual = window.location.pathname.split('/').pop();

    if (perfil === 'OPERADOR') {
        sidebarMenu.innerHTML = `
            <a href="dashboard-operador.html" class="menu-link ${paginaAtual === 'dashboard-operador.html' ? 'active' : ''}">
                <i class="fas fa-chart-pie"></i>
                <span>Dashboard</span>
            </a>
            <a href="cadastro.html" class="menu-link ${paginaAtual === 'cadastro.html' ? 'active' : ''}">
                <i class="fas fa-ship"></i>
                <span>Cadastro Marítimo</span>
            </a>
            <a href="previsao.html" class="menu-link ${paginaAtual === 'previsao.html' ? 'active' : ''}">
                <i class="fas fa-calendar-alt"></i>
                <span>Previsão de Chegada</span>
            </a>
        `;
    } else if (perfil === 'IMPORTACAO') {
        sidebarMenu.innerHTML = `
            <a href="previsao.html" class="menu-link ${paginaAtual === 'previsao.html' ? 'active' : ''}">
                <i class="fas fa-calendar-alt"></i>
                <span>Previsão de Chegada</span>
            </a>
            <a href="historico.html" class="menu-link ${paginaAtual === 'historico.html' ? 'active' : ''}">
                <i class="fas fa-history"></i>
                <span>Histórico</span>
            </a>
        `;
    } else if (perfil === 'CADASTRO_NIL') {
        sidebarMenu.innerHTML = `
            <a href="cadastro.html" class="menu-link ${paginaAtual === 'cadastro.html' ? 'active' : ''}">
                <i class="fas fa-ship"></i>
                <span>Cadastro Marítimo</span>
            </a>
            <a href="historico.html" class="menu-link ${paginaAtual === 'historico.html' ? 'active' : ''}">
                <i class="fas fa-history"></i>
                <span>Histórico</span>
            </a>
        `;
    } else if (perfil === 'VISUALIZADOR') {
        sidebarMenu.innerHTML = `
            <a href="historico.html" class="menu-link ${paginaAtual === 'historico.html' ? 'active' : ''}">
                <i class="fas fa-history"></i>
                <span>Histórico</span>
            </a>
        `;
    } else if (perfil === 'OPERADOR 2') {
        sidebarMenu.innerHTML = `
            <a href="index.html" class="menu-link ${paginaAtual === 'index.html' || paginaAtual === '' ? 'active' : ''}">
                <i class="fas fa-chart-pie"></i>
                <span>Dashboard</span>
            </a>
            <a href="cadastro.html" class="menu-link ${paginaAtual === 'cadastro.html' ? 'active' : ''}">
                <i class="fas fa-ship"></i>
                <span>Cadastro Marítimo</span>
            </a>
            <a href="historico.html" class="menu-link ${paginaAtual === 'historico.html' ? 'active' : ''}">
                <i class="fas fa-history"></i>
                <span>Histórico</span>
            </a>
            <a href="previsao.html" class="menu-link ${paginaAtual === 'previsao.html' ? 'active' : ''}">
                <i class="fas fa-calendar-alt"></i>
                <span>Previsão de Chegada</span>
            </a>
        `;
    } else if (perfil === 'SUPERVISOR') {
        sidebarMenu.innerHTML = `
            <a href="index.html" class="menu-link ${paginaAtual === 'index.html' || paginaAtual === '' ? 'active' : ''}">
                <i class="fas fa-chart-pie"></i>
                <span>Dashboard</span>
            </a>
            <a href="historico.html" class="menu-link ${paginaAtual === 'historico.html' ? 'active' : ''}">
                <i class="fas fa-history"></i>
                <span>Histórico</span>
            </a>
        `;
    } else if (perfil === 'ADMIN') {
        sidebarMenu.innerHTML = `
            <a href="index.html" class="menu-link ${paginaAtual === 'index.html' || paginaAtual === '' ? 'active' : ''}">
                <i class="fas fa-chart-pie"></i>
                <span>Dashboard</span>
            </a>
            <a href="cadastro.html" class="menu-link ${paginaAtual === 'cadastro.html' ? 'active' : ''}">
                <i class="fas fa-ship"></i>
                <span>Cadastro Marítimo</span>
            </a>
            <a href="historico.html" class="menu-link ${paginaAtual === 'historico.html' ? 'active' : ''}">
                <i class="fas fa-history"></i>
                <span>Histórico</span>
            </a>
            <a href="previsao.html" class="menu-link ${paginaAtual === 'previsao.html' ? 'active' : ''}">
                <i class="fas fa-calendar-alt"></i>
                <span>Previsão de Chegada</span>
            </a>
            <a href="admin-usuarios.html" class="menu-link ${paginaAtual === 'admin-usuarios.html' ? 'active' : ''}">
                <i class="fas fa-users-cog"></i>
                <span>Usuários</span>
            </a>
        `;
    }
}

// ================= LOGIN =================
function inicializarLogin() {
    const form = document.getElementById('formLogin');
    if (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            realizarLogin();
        });
    }
}

function realizarLogin() {
    const usuario = document.getElementById('usuario').value.trim();
    const senha = document.getElementById('senha').value;
    const mensagemErro = document.getElementById('mensagemErro');

    mensagemErro.textContent = '';
    mensagemErro.classList.remove('show');

    if (!window.Auth || !window.apiClient) {
        mensagemErro.textContent = 'Serviço de autenticação indisponível.';
        mensagemErro.classList.add('show');
        return;
    }

    window.Auth.login(usuario, senha)
        .then((user) => {
            const perfil = String(user.role || 'OPERADOR').trim().toUpperCase();

            if (perfil === 'OPERADOR') {
                window.location.href = 'dashboard-operador.html';
            } else if (perfil === 'IMPORTACAO') {
                window.location.href = 'previsao.html';
            } else if (perfil === 'CADASTRO_NIL') {
                window.location.href = 'cadastro.html';
            } else if (perfil === 'VISUALIZADOR') {
                window.location.href = 'nil.html';
            } else if (perfil === 'OPERADOR 2') {
                window.location.href = 'index.html';
            } else if (perfil === 'SUPERVISOR') {
                window.location.href = 'index.html';
            } else {
                window.location.href = 'index.html';
            }
        })
        .catch((err) => {
            console.error(err);
            mensagemErro.textContent = 'Usuário ou senha inválidos!';
            mensagemErro.classList.add('show');
            setTimeout(() => {
                mensagemErro.textContent = '';
                mensagemErro.classList.remove('show');
            }, 3000);
        });
}

// ================= SAIR =================
function sair() {
    if (confirm('Deseja realmente sair do sistema?')) {
        if (window.Auth) {
            window.Auth.logout().finally(() => {
                window.location.href = 'login.html';
            });
        } else {
            const finalizarLogout = () => {
                localStorage.removeItem('authToken_v2');
                localStorage.removeItem('authToken');
                localStorage.removeItem('usuarioLogado');
                localStorage.removeItem('perfilUsuario');
                localStorage.removeItem('usuarioId');
                localStorage.removeItem('versao_sessao');
                window.location.href = 'login.html';
            };
            const token = localStorage.getItem('authToken_v2');
            const deviceId = obterDeviceIdSessao();

            if (window.apiClient?.removeActiveSession && token && deviceId) {
                window.apiClient.removeActiveSession(token, deviceId)
                    .catch((err) => console.error('Erro ao remover sessão ativa:', err))
                    .finally(finalizarLogout);
            } else {
                finalizarLogout();
            }
        }
    }
}

// ================= VALIDAR PERMISSÃO ADMIN =================
function validarPermissaoAdmin() {
    const perfil = obterPerfilUsuario();
    return perfil === 'ADMIN';
}

// ================= INICIALIZAR PÁGINA =================
function inicializarPagina() {
    const pagina = window.location.pathname.split('/').pop();

    if (pagina === 'login.html') {
        inicializarLogin();
    } else if (pagina === 'index.html' || pagina === '') {
        carregarDashboard();
    } else if (pagina === 'cadastro.html') {
        inicializarCadastroMaritimo();
    } else if (pagina === 'cadastro-aereo.html') {
        inicializarCadastroAereo();
    } else if (pagina === 'historico.html') {
        carregarHistorico();
    } else if (pagina === 'previsao.html') {
        // Previsão é inicializada pelo previsao.js
    }
}

// ================= CADASTRO MARÍTIMO =================
function inicializarCadastroMaritimo() {
    const form = document.getElementById('formCadastroMaritimo');
    if (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            salvarContainer('maritimo');
        });

        // Adicionar conversão automática para maiúsculo
        adicionarConversaoMaiusculo('sj');
        adicionarConversaoMaiusculo('container');
        adicionarConversaoMaiusculo('cte');
        adicionarConversaoMaiusculo('responsavel');
    }
}

// ================= CADASTRO AÉREO =================
function inicializarCadastroAereo() {
    const form = document.getElementById('formCadastroAereo');
    if (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            salvarContainer('aereo');
        });

        // Adicionar conversão automática para maiúsculo
        adicionarConversaoMaiusculo('sjAereo');
        adicionarConversaoMaiusculo('containerAereo');
        adicionarConversaoMaiusculo('cteAereo');
        adicionarConversaoMaiusculo('responsavelAereo');
    }
}

// ================= ADICIONAR CONVERSÃO MAIÚSCULO =================
// Converte automaticamente para maiúsculo ao digitar
function adicionarConversaoMaiusculo(elementId) {
    const element = document.getElementById(elementId);
    if (element) {
        element.addEventListener('input', function (e) {
            const start = e.target.selectionStart;
            const end = e.target.selectionEnd;
            e.target.value = e.target.value.toUpperCase();
            e.target.setSelectionRange(start, end);
        });
    }
}

// ================= FORMATAR MAIÚSCULO =================
// Remove espaços duplicados, caracteres invisíveis e converte para maiúsculo
function formatarMaiusculo(valor) {
    if (valor == null) return '';

    return String(valor)
        .normalize('NFKC')
        .replace(/[\u200B-\u200D\u2060\uFEFF\u00A0]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
}

function normalizarContainer(valor) {
    return formatarMaiusculo(valor).replace(/[^A-Z0-9]/g, '');
}

function validarFormatoSJ(sj) {
    return /^[A-Z]{2}[0-9]{4}\/[0-9]{2}$/.test(formatarMaiusculo(sj).replace(/\s+/g, ''));
}

// ================= VALIDAR ISO CONTAINER =================
// Valida formato ISO 6346: 4 letras + 7 números
function validarISOContainer(container) {
    const regex = /^[A-Z]{4}[0-9]{7}$/;
    return regex.test(container);
}

// ================= VALIDAR CONTAINER =================
function validarContainer(container) {
    return container.length === 11;
}

// ================= VALIDAR CAMPOS =================
function validarCampos(dados) {
    // Verificar se todos os campos estão preenchidos
    for (let campo in dados) {
        if (!dados[campo] || dados[campo].trim() === '') {
            return { valido: false, mensagem: 'Todos os campos são obrigatórios!' };
        }

        if (!validarFormatoSJ(dados.sj)) {
            return { valido: false, mensagem: 'SJ inválido! Use 2 letras iniciais e 9 caracteres (ex: SJ1441/26).' };
        }
    }

    // Validar container (11 caracteres)
    if (!validarContainer(dados.container)) {
        return { valido: false, mensagem: 'Container inválido! Deve conter exatamente 11 caracteres.' };
    }

    // Validar formato ISO 6346
    if (!validarISOContainer(dados.container)) {
        return { valido: false, mensagem: 'Container fora do padrão ISO (AAAA9999999).' };
    }

    // Verificar container duplicado no histórico
    if (validarContainerDuplicado(dados.container, dados.sj)) {
        return { valido: false, mensagem: 'Este container já está cadastrado para este mesmo processo SJ/ZJ!' };
    }

    return { valido: true };
}

// ================= VALIDAR CONTAINER DUPLICADO =================
function validarContainerDuplicado(container, sj, idExcluir = null) {
    const historico = window.DB?.obter('historico') || [];
    const containerNorm = formatarMaiusculo(container);
    const sjNorm = formatarMaiusculo(sj).replace(/\s+/g, '');
    return historico.some(item => {
        if (!item || !item.container) return false;
        if (idExcluir && item.id === idExcluir) return false;
        return formatarMaiusculo(item.container) === containerNorm &&
            formatarMaiusculo(item.sj).replace(/\s+/g, '') === sjNorm;
    });
}

// ================= VALIDAR CONTAINER EXISTENTE EM PREVISÃO =================
async function validarContainerExistenteEmPrevisao(container, sj) {
    const containerNorm = normalizarContainer(container);
    if (!containerNorm) return false;

    try {
        if (window.DB?.sincronizarPrevisoesChegada) {
            await window.DB.sincronizarPrevisoesChegada();
        }
    } catch (err) {
        console.warn('Não foi possível sincronizar previsões antes da validação:', err);
    }

    const previsoes = window.DB?.obter('previsoesChegada') || [];
    return previsoes.some((item) => {
        if (!item || !item.container) return false;

        const status = formatarMaiusculo(item.status || '');
        if (['CHEGOU', 'CANCELADO'].includes(status)) return false;

        return normalizarContainer(item.container) === containerNorm &&
            formatarMaiusculo(item.sj).replace(/\s+/g, '') ===
            formatarMaiusculo(sj).replace(/\s+/g, '');
    });
}

// ================= VALIDAR CONTAINER NA MESMA SJ =================
function validarContainerNaMesmaSJ(sj, container) {
    const historico = DB.obter('historico') || [];
    return historico.some(item => item.sj === sj && item.container === container);
}

// ================= VALIDAR SJ JÁ CADASTRADA =================
function validarSJJaCadastrada(sj) {
    const historico = DB.obter('historico') || [];
    return historico.some(item => item.sj === sj);
}

// ================= CALCULAR TEMPO =================
function calcularTempo(horaInicio, horaFinal) {
    const [horaIni, minIni] = horaInicio.split(':').map(Number);
    const [horaFim, minFim] = horaFinal.split(':').map(Number);

    const minutosInicio = horaIni * 60 + minIni;
    const minutosFinal = horaFim * 60 + minFim;

    const diferencaMinutos = minutosFinal - minutosInicio;

    if (diferencaMinutos < 0) {
        return { valido: false, minutos: 0, formatado: '00:00' };
    }

    const horas = Math.floor(diferencaMinutos / 60);
    const minutos = diferencaMinutos % 60;
    const formatado = `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;

    return { valido: true, minutos: diferencaMinutos, formatado: formatado };
}

// ================= PESQUISAR SJ =================
function pesquisarSJ() {
    const sj = document.getElementById('sj').value.trim();
    const mensagemErro = document.getElementById('mensagemErro');
    const mensagemSucesso = document.getElementById('mensagemSucesso');

    // Limpar mensagens
    mensagemErro.textContent = '';
    mensagemErro.classList.remove('show');
    mensagemSucesso.textContent = '';
    mensagemSucesso.classList.remove('show');

    if (!sj) {
        mensagemErro.textContent = 'Digite o SJ para pesquisar!';
        mensagemErro.classList.add('show');
        return;
    }

    const historico = DB.obter('historico') || [];
    const sjExiste = historico.some(item => item.sj === sj);

    if (sjExiste) {
        mensagemSucesso.textContent = 'SJ encontrada no sistema!';
        mensagemSucesso.classList.add('show');
    } else {
        mensagemSucesso.textContent = 'SJ disponível para cadastro!';
        mensagemSucesso.classList.add('show');
    }
}

function pesquisarSJAereo() {
    const sj = document.getElementById('sjAereo').value.trim();
    const mensagemErro = document.getElementById('mensagemErroAereo');
    const mensagemSucesso = document.getElementById('mensagemSucessoAereo');

    // Limpar mensagens
    mensagemErro.textContent = '';
    mensagemErro.classList.remove('show');
    mensagemSucesso.textContent = '';
    mensagemSucesso.classList.remove('show');

    if (!sj) {
        mensagemErro.textContent = 'Digite o SJ para pesquisar!';
        mensagemErro.classList.add('show');
        return;
    }

    const historico = DB.obter('historico') || [];
    const sjExiste = historico.some(item => item.sj === sj);

    if (sjExiste) {
        mensagemSucesso.textContent = 'SJ encontrada no sistema!';
        mensagemSucesso.classList.add('show');
    } else {
        mensagemSucesso.textContent = 'SJ disponível para cadastro!';
        mensagemSucesso.classList.add('show');
    }
}

// ================= SALVAR CONTAINER (HISTÓRICO) =================
async function salvarContainer(tipo) {
    let dados;
    let mensagemErro, mensagemSucesso;

    // Define os elementos de mensagem e captura os dados com base no formulário de origem
    if (tipo === 'maritimo') {
        // Obter data do formulário ou usar data atual
        const dataInputMaritima = document.getElementById('dataRegistro').value;
        let dataRegistroMaritima;
        if (dataInputMaritima) {
            // Converter data do input em ISO string (considerando fuso horário local)
            dataRegistroMaritima = new Date(dataInputMaritima + 'T00:00:00').toISOString();
        } else {
            // Usar data/hora atual se não fornecida
            dataRegistroMaritima = new Date().toISOString();
        }
        
        dados = {
            sj: formatarMaiusculo(document.getElementById('sj').value),
            container: formatarMaiusculo(document.getElementById('container').value),
            cte: formatarMaiusculo(document.getElementById('cte').value),
            doca: document.getElementById('doca').value,
            horaInicio: document.getElementById('horaInicio').value,
            horaFinal: document.getElementById('horaFinal').value,
            responsavel: formatarMaiusculo(document.getElementById('responsavel').value),
            modalidade: 'Marítimo', // Identificador para o histórico
            dataRegistro: dataRegistroMaritima
        };
        mensagemErro = document.getElementById('mensagemErro');
        mensagemSucesso = document.getElementById('mensagemSucesso');
    } else {
        // Lógica específica para o Cadastro Aéreo
        // Obter data do formulário ou usar data atual
        const dataInputAereo = document.getElementById('dataRegistroAereo').value;
        let dataRegistroAereo;
        if (dataInputAereo) {
            // Converter data do input em ISO string (considerando fuso horário local)
            dataRegistroAereo = new Date(dataInputAereo + 'T00:00:00').toISOString();
        } else {
            // Usar data/hora atual se não fornecida
            dataRegistroAereo = new Date().toISOString();
        }
        
        dados = {
            sj: formatarMaiusculo(document.getElementById('sjAereo').value),
            container: formatarMaiusculo(document.getElementById('containerAereo').value),
            cte: formatarMaiusculo(document.getElementById('cteAereo').value),
            doca: document.getElementById('docaAereo').value,
            horaInicio: document.getElementById('horaInicioAereo').value,
            horaFinal: document.getElementById('horaFinalAereo').value,
            responsavel: formatarMaiusculo(document.getElementById('responsavelAereo').value),
            modalidade: 'Aéreo', // Identificador para o histórico
            dataRegistro: dataRegistroAereo
        };
        mensagemErro = document.getElementById('mensagemErroAereo');
        mensagemSucesso = document.getElementById('mensagemSucessoAereo');
    }

    // Limpar mensagens anteriores
    mensagemErro.textContent = '';
    mensagemErro.classList.remove('show');
    mensagemSucesso.textContent = '';
    mensagemSucesso.classList.remove('show');

    // Validar campos obrigatórios e formato
    const validacao = validarCampos(dados);
    if (!validacao.valido) {
        mensagemErro.textContent = validacao.mensagem;
        mensagemErro.classList.add('show');
        return;
    }

    // Impedir operador de cadastrar marítimo quando container já consta em previsão de chegada
    if (tipo === 'maritimo' && obterPerfilUsuario() === 'OPERADOR') {
        const existeEmPrevisao = await validarContainerExistenteEmPrevisao(dados.container, dados.sj);
        if (existeEmPrevisao) {
            mensagemErro.textContent = 'Container já existe na Previsão de Chegada.';
            mensagemErro.classList.add('show');
            return;
        }
    }

    // Calcular tempo de descarregamento
    const tempo = calcularTempo(dados.horaInicio, dados.horaFinal);
    if (!tempo.valido) {
        mensagemErro.textContent = 'A hora final deve ser maior que a hora de início!';
        mensagemErro.classList.add('show');
        return;
    }

    // Adicionar metadados de tempo aos dados
    dados.tempoMinutos = tempo.minutos;
    dados.tempoFormatado = tempo.formatado;

    // Persistência: Envia para a API e atualiza o armazenamento local
    if (window.DB && typeof DB.adicionarHistorico === "function") {
        DB.adicionarHistorico(dados)
            .then(() => {
                mensagemSucesso.textContent = 'Container registado com sucesso!';
                mensagemSucesso.classList.add('show');

                // Limpa o formulário após o sucesso
                setTimeout(() => {
                    limparFormulario(tipo === 'maritimo' ? 'formCadastroMaritimo' : 'formCadastroAereo');
                    mensagemSucesso.classList.remove('show');
                }, 2000);
            })
            .catch((err) => {
                console.error("Erro ao salvar:", err);
                const mensagem = err?.message || '';
                mensagemErro.textContent = mensagem.includes('Container já registrado') || mensagem.includes('Container já existe')
                    ? mensagem
                    : 'Erro ao guardar no servidor. Tente novamente.';
                mensagemErro.classList.add('show');
            });
    } else {
        mensagemErro.textContent = 'Camada de armazenamento (DB) indisponível.';
        mensagemErro.classList.add('show');
    }
}

// ================= LIMPAR FORMULÁRIO =================
function limparFormulario(formId) {
    document.getElementById(formId).reset();

    // Limpar mensagens
    const mensagensErro = document.querySelectorAll('.error-message');
    const mensagensSucesso = document.querySelectorAll('.success-message');

    mensagensErro.forEach(msg => {
        msg.textContent = '';
        msg.classList.remove('show');
    });

    mensagensSucesso.forEach(msg => {
        msg.textContent = '';
        msg.classList.remove('show');
    });
}

// ================= HISTÓRICO =================
function carregarHistorico() {
    const historico = DB.obter('historico');
    exibirHistorico(historico);
}

function exibirHistorico(dados) {
    const tbody = document.getElementById('tabelaHistorico');
    const isAdmin = validarPermissaoAdmin();
    const podeEditar = verificarPermissaoEdicao();
    const mostrarAcoes = isAdmin || podeEditar;

    if (dados.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${mostrarAcoes ? '11' : '10'}" class="no-data">Nenhum registro encontrado</td></tr>`;
        return;
    }

    tbody.innerHTML = '';

    dados.forEach((item) => {
        const dataRegistro = new Date(item.dataRegistro);
        const dataFormatada = dataRegistro.toLocaleDateString('pt-BR');

        const botoes = [];
        
        if (podeEditar && item.id) {
            botoes.push(`<button class="btn btn-sm" style="background: #00469B; color: white; padding: 6px 12px; margin-right: 4px;" onclick="abrirModalEdicao(${item.id})"><i class="fas fa-edit"></i></button>`);
        }
        
        if (isAdmin && item.id) {
            botoes.push(`<button class="btn btn-sm" style="background: #dc3545; color: white; padding: 6px 12px;" onclick="confirmarExclusao(${item.id})"><i class="fas fa-trash"></i></button>`);
        }

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${item.sj}</td>
            <td>${item.container}</td>
            <td>${item.cte}</td>
            <td>${item.doca}</td>
            <td>${item.horaInicio}</td>
            <td>${item.horaFinal}</td>
            <td>${item.responsavel}</td>
            <td>${item.transportadora || '-'}</td>
            <td>${dataFormatada}</td>
            <td>${item.modalidade}</td>
            ${mostrarAcoes && item.id ? `<td>${botoes.join('')}</td>` : ''}
        `;

        tbody.appendChild(tr);
    });
}

// ================= FILTROS =================
function aplicarFiltros() {
    const historico = DB.obter('historico');

    const sj = document.getElementById('filtroSJHistorico').value.toUpperCase().trim();
    const ordenar = document.getElementById('filtroOrdenarHistorico').value;

    let dadosFiltrados = historico.filter(item => {
        let passa = true;

        if (sj && !item.sj.includes(sj)) passa = false;

        return passa;
    });

    // Aplicar ordenação crescente se selecionado
    if (ordenar === 'crescente') {
        dadosFiltrados.sort((a, b) => a.sj.localeCompare(b.sj));
    }

    exibirHistorico(dadosFiltrados);
}

function limparFiltros() {
    document.getElementById('filtroSJHistorico').value = '';
    document.getElementById('filtroOrdenarHistorico').value = '';
    carregarHistorico();
}

// ================= DASHBOARD =================
function carregarDashboard() {
    const historico = DB.obter('historico');

    // Criar filtro de mês se não existir
    criarFiltroMes();

    renderizarDashboard(historico);
}

function renderizarDashboard(historico) {
    atualizarCards(historico);

    // Destruir gráficos antigos e criar novos
    destruirGraficosAntigos();
    criarGraficoDia(historico);
    criarGraficoSemana(historico);
    criarGraficoMes(historico);
    criarGraficoDoca(historico);
    criarGraficoResponsaveis(historico);
    criarGraficoTransportadoras(historico);
}

// ================= CRIAR FILTRO MÊS =================
function criarFiltroMes() {
    const filtroExiste = document.getElementById('filtroMes');
    if (filtroExiste) return;

    const kpiRow = document.querySelector('.kpi-row');
    if (!kpiRow) return;

    const filtroDiv = document.createElement('div');
    filtroDiv.style.marginBottom = '28px';
    filtroDiv.innerHTML = `
        <label for="filtroMes" style="color: #00469B; font-weight: 600; margin-right: 12px;">Filtrar por Mês:</label>
        <select id="filtroMes" onchange="filtrarPorMes()" style="padding: 10px 16px; border: 2px solid #E6F0FA; border-radius: 8px; font-weight: 500;">
            <option value="">Mês Atual</option>
            <option value="0">Janeiro</option>
            <option value="1">Fevereiro</option>
            <option value="2">Março</option>
            <option value="3">Abril</option>
            <option value="4">Maio</option>
            <option value="5">Junho</option>
            <option value="6">Julho</option>
            <option value="7">Agosto</option>
            <option value="8">Setembro</option>
            <option value="9">Outubro</option>
            <option value="10">Novembro</option>
            <option value="11">Dezembro</option>
        </select>
    `;

    kpiRow.parentNode.insertBefore(filtroDiv, kpiRow);
}

// ================= FILTRAR POR MÊS =================
function filtrarPorMes() {
    const mesSelecionado = document.getElementById('filtroMes').value;
    const historico = DB.obter('historico');

    let historicoFiltrado;

    if (mesSelecionado === '') {
        // Mês atual
        const mesAtual = new Date().getMonth();
        const anoAtual = new Date().getFullYear();
        historicoFiltrado = historico.filter(item => {
            const data = new Date(item.dataRegistro);
            return data.getMonth() === mesAtual && data.getFullYear() === anoAtual;
        });
    } else {
        // Mês selecionado
        const mes = parseInt(mesSelecionado, 10);
        const anoAtual = new Date().getFullYear();
        historicoFiltrado = historico.filter(item => {
            const data = new Date(item.dataRegistro);
            return data.getMonth() === mes && data.getFullYear() === anoAtual;
        });
    }

    renderizarDashboard(historicoFiltrado);
}

// ================= CALCULAR MÉDIA DIÁRIA =================
function calcularMediaDiaria(historico) {
    if (historico.length === 0) return 0;

    const diasComRegistro = new Set();
    historico.forEach(item => {
        const data = new Date(item.dataRegistro);
        const dataStr = data.toISOString().split('T')[0];
        diasComRegistro.add(dataStr);
    });

    const totalDias = diasComRegistro.size;
    return totalDias > 0 ? (historico.length / totalDias).toFixed(1) : 0;
}

// ================= CALCULAR CONTAINER MAIS DEMORADO =================
function calcularContainerMaisDemorado(historico) {
    if (historico.length === 0) return { container: '-', tempo: '00:00' };

    let maisDemorado = historico[0];
    historico.forEach(item => {
        if (item.tempoMinutos && item.tempoMinutos > (maisDemorado.tempoMinutos || 0)) {
            maisDemorado = item;
        }
    });

    return {
        container: maisDemorado.container || '-',
        tempo: maisDemorado.tempoFormatado || '00:00'
    };
}

// ================= OBTER PREVISÕES PENDENTES =================
function obterPrevisoesPendentes(previsoes) {
    const historico = DB.obter('historico') || [];
    const containersNoHistorico = new Set(
        historico
            .map(item => (item?.container || '').toString().trim().toUpperCase())
            .filter(Boolean)
    );

    return previsoes.filter(item => {
        const status = String(item.status || '').trim().toUpperCase();
        const container = String(item.container || '').trim().toUpperCase();
        return status !== 'CHEGOU' && status !== 'CANCELADO' && !containersNoHistorico.has(container);
    });
}

function isUsuarioIsabelaRocha() {
    return String(localStorage.getItem('usuarioLogado') || '').toUpperCase() === 'ISABELAROCHA';
}

// ================= CARREGAR PREVISÕES HOJE =================
function carregarPrevisoesHoje() {
    const previsoes = DB.obter('previsoesChegada');
    const hoje = new Date().toISOString().split('T')[0];

    const previsoesHoje = obterPrevisoesPendentes(previsoes).filter(item => item.dataPrevisao === hoje);

    const statusCount = {
        PREVISTO: 0,
        CONFIRMADO: 0,
        ATRASADO: 0,
        CANCELADO: 0
    };

    previsoesHoje.forEach(item => {
        const status = String(item.status || '').trim().toUpperCase();
        if (statusCount[status] !== undefined) {
            statusCount[status]++;
        }
    });

    return {
        total: previsoesHoje.length,
        statusCount: statusCount
    };
}
function atualizarCards(historico) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const inicioSemana = new Date(hoje);
    inicioSemana.setDate(inicioSemana.getDate() - 7);

    const inicioMes = new Date(hoje);
    inicioMes.setMonth(inicioMes.getMonth() - 1);

    // Total de containers que chegaram (histórico completo)
    const totalChegados = historico.length;
    const elemTotalChegados = document.getElementById('totalChegados');
    if (elemTotalChegados) elemTotalChegados.textContent = totalChegados;

    // Containers na semana
    const containersSemana = historico.filter(item => {
        const dataRegistro = new Date(item.dataRegistro);
        return dataRegistro >= inicioSemana;
    }).length;

    const elemSemana = document.getElementById('containersSemana');
    if (elemSemana) elemSemana.textContent = containersSemana;

    // Containers no mês
    const containersMes = historico.filter(item => {
        const dataRegistro = new Date(item.dataRegistro);
        return dataRegistro >= inicioMes;
    }).length;

    const elemMes = document.getElementById('containersMes');
    if (elemMes) elemMes.textContent = containersMes;

    // Doca mais movimentada (hoje)
    const docas = {};
    historico.filter(item => {
        const dataRegistro = new Date(item.dataRegistro);
        dataRegistro.setHours(0, 0, 0, 0);
        return dataRegistro.getTime() === hoje.getTime();
    }).forEach(item => {
        docas[item.doca] = (docas[item.doca] || 0) + 1;
    });

    let docaMaisMovimentada = '-';
    let maxMovimentacao = 0;

    for (let doca in docas) {
        if (docas[doca] > maxMovimentacao) {
            maxMovimentacao = docas[doca];
            docaMaisMovimentada = `Doca ${doca}`;
        }
    }

    const elemDoca = document.getElementById('docaMaisMovimentada');
    if (elemDoca) elemDoca.textContent = docaMaisMovimentada;

    // Média diária
    const mediaDiaria = calcularMediaDiaria(historico);
    const elemMedia = document.getElementById('mediaDiaria');
    if (elemMedia) elemMedia.textContent = mediaDiaria;

    // Container mais demorado
    const containerMaisDemorado = calcularContainerMaisDemorado(historico);
    const elemContainerDemorado = document.getElementById('containerMaisDemorado');
    if (elemContainerDemorado) {
        elemContainerDemorado.textContent = `${containerMaisDemorado.container} (${containerMaisDemorado.tempo})`;
    }

    // Previsões para hoje
    const previsoesHoje = carregarPrevisoesHoje();
    const elemPrevisoes = document.getElementById('previsoesHoje');
    if (elemPrevisoes) {
        elemPrevisoes.textContent = previsoesHoje.total;
    }

    // Containers que chegaram hoje
    const chegadasHoje = contarChegadasHoje();
    const elemChegadas = document.getElementById('chegadasHoje');
    if (elemChegadas) {
        elemChegadas.textContent = chegadasHoje;
    }

}

// ================= CONFIRMAR EXCLUSÃO =================
function confirmarExclusao(id) {
    if (!validarPermissaoAdmin()) {
        alert('Apenas ADMIN pode excluir registros.');
        return;
    }

    const modal = document.getElementById('modalConfirmacao');
    if (modal) {
        modal.style.display = 'flex';
        modal.dataset.id = id;
    }
}

// ================= EXCLUIR REGISTRO =================
function excluirRegistro() {
    if (!validarPermissaoAdmin()) {
        alert('Apenas ADMIN pode excluir registros.');
        return;
    }

    const modal = document.getElementById('modalConfirmacao');
    const id = parseInt(modal.dataset.id, 10);

    if (!id) {
        alert('Registro inválido para exclusão.');
        return;
    }

    DB.removerHistorico(id)
        .then(() => {
            fecharModalConfirmacao();
            carregarHistorico();
        })
        .catch(() => {
            alert('Erro ao excluir registro no servidor. Tente novamente.');
        });
}

// ================= FECHAR MODAL CONFIRMAÇÃO =================
function fecharModalConfirmacao() {
    const modal = document.getElementById('modalConfirmacao');
    if (modal) {
        modal.style.display = 'none';
    }
}

// ================= VERIFICAR PERMISSÃO EDIÇÃO =================
function verificarPermissaoEdicao() {
    const usuarioLogado = localStorage.getItem('usuarioLogado');
    const perfil = obterPerfilUsuario();
    return perfil !== 'CADASTRO_NIL' &&
        perfil !== 'OPERADOR 2' &&
        perfil !== 'SUPERVISOR' &&
        usuarioLogado && usuarioLogado.toUpperCase() === 'ISABELAROCHA';
}

// ================= ABRIR MODAL EDIÇÃO =================
function abrirModalEdicao(id) {
    if (!verificarPermissaoEdicao()) {
        alert('Apenas IsabelaRocha pode editar registros.');
        return;
    }

    const historico = DB.obter('historico');
    const item = historico.find(h => h.id === id);

    if (!item) {
        alert('Registro não encontrado.');
        return;
    }

    // Preencher os campos do formulário
    document.getElementById('editSJ').value = item.sj || '';
    document.getElementById('editContainer').value = item.container || '';
    document.getElementById('editCTE').value = item.cte || '';
    document.getElementById('editDoca').value = item.doca || '';
    document.getElementById('editHoraInicio').value = item.horaInicio || '';
    document.getElementById('editHoraFinal').value = item.horaFinal || '';
    document.getElementById('editResponsavel').value = item.responsavel || '';
    document.getElementById('editTransportadora').value = item.transportadora || '';
    document.getElementById('editModalidade').value = item.modalidade || '';
    
    // Preencher data do registro
    if (item.dataRegistro) {
        const dataObj = new Date(item.dataRegistro);
        const dataFormatada = dataObj.toISOString().split('T')[0];
        document.getElementById('editDataRegistro').value = dataFormatada;
    } else {
        document.getElementById('editDataRegistro').value = '';
    }

    // Abrir modal
    const modal = document.getElementById('modalEdicao');
    if (modal) {
        modal.style.display = 'flex';
        modal.dataset.id = id;
    }
}

// ================= FECHAR MODAL EDIÇÃO =================
function fecharModalEdicao() {
    const modal = document.getElementById('modalEdicao');
    if (modal) {
        modal.style.display = 'none';
    }
}

// ================= SALVAR EDIÇÃO =================
function salvarEdicao() {
    if (!verificarPermissaoEdicao()) {
        alert('Apenas IsabelaRocha pode editar registros.');
        return;
    }

    const modal = document.getElementById('modalEdicao');
    const id = parseInt(modal.dataset.id, 10);

    if (!id) {
        alert('Registro inválido para edição.');
        return;
    }

    // Obter data do formulário ou usar data atual do registro
    const dataInputEdicao = document.getElementById('editDataRegistro').value;
    let dataRegistroEdicao;
    if (dataInputEdicao) {
        // Converter data do input em ISO string
        dataRegistroEdicao = new Date(dataInputEdicao + 'T00:00:00').toISOString();
    } else {
        // Manter data original se não alterada
        const historico = DB.obter('historico');
        const itemOriginal = historico.find(h => h.id === id);
        dataRegistroEdicao = itemOriginal?.dataRegistro || new Date().toISOString();
    }
    
    const dados = {
        sj: document.getElementById('editSJ').value.toUpperCase().trim(),
        container: document.getElementById('editContainer').value.toUpperCase().trim(),
        cte: document.getElementById('editCTE').value.toUpperCase().trim(),
        doca: document.getElementById('editDoca').value,
        horaInicio: document.getElementById('editHoraInicio').value,
        horaFinal: document.getElementById('editHoraFinal').value,
        responsavel: document.getElementById('editResponsavel').value.toUpperCase().trim(),
        transportadora: document.getElementById('editTransportadora').value.toUpperCase().trim(),
        modalidade: document.getElementById('editModalidade').value,
        dataRegistro: dataRegistroEdicao
    };

    // Validar campos obrigatórios
    if (!dados.sj || !dados.container || !dados.cte || !dados.doca) {
        alert('Campos obrigatórios: SJ, Container, CTE e Doca!');
        return;
    }

    if (!validarFormatoSJ(dados.sj)) {
        alert('SJ inválido! Use 2 letras iniciais e 9 caracteres (ex: SJ1441/26).');
        return;
    }

    // Validar container duplicado no mesmo processo
    if (validarContainerDuplicado(dados.container, dados.sj, id)) {
        alert('Este container já está cadastrado para este mesmo processo SJ/ZJ!');
        return;
    }

    DB.atualizarHistorico(id, dados)
        .then(() => {
            fecharModalEdicao();
            carregarHistorico();
            alert('Registro atualizado com sucesso!');
        })
        .catch((err) => {
            console.error('Erro ao atualizar:', err);
            alert('Erro ao atualizar registro: ' + (err.message || 'Tente novamente'));
        });
}

// ================= CONTAR CHEGADAS HOJE =================
function contarChegadasHoje() {
    const historico = DB.obter('historico') || [];
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    return historico.filter(item => {
        if (!item.dataRegistro) return false;
        const dataRegistro = new Date(item.dataRegistro);
        dataRegistro.setHours(0, 0, 0, 0);
        return dataRegistro.getTime() === hoje.getTime();
    }).length;
}

// ================= GRÁFICO POR DIA =================
function criarGraficoDia(historico) {
    const ctx = document.getElementById('chartDia');
    if (!ctx) return;

    const labels = [];
    const dados = [];

    for (let i = 6; i >= 0; i--) {
        const data = new Date();
        data.setDate(data.getDate() - i);
        data.setHours(0, 0, 0, 0);

        labels.push(data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));

        const count = historico.filter(item => {
            const dataRegistro = new Date(item.dataRegistro);
            dataRegistro.setHours(0, 0, 0, 0);
            return dataRegistro.getTime() === data.getTime();
        }).length;

        dados.push(count);
    }

    chartsInstances.chartDia = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Containers',
                data: dados,
                backgroundColor: 'rgba(44, 82, 130, 0.8)',
                borderColor: 'rgba(44, 82, 130, 1)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

// ================= GRÁFICO POR SEMANA =================
function criarGraficoSemana(historico) {
    const ctx = document.getElementById('chartSemana');
    if (!ctx) return;

    const labels = [];
    const dados = [];

    for (let i = 3; i >= 0; i--) {
        const dataFim = new Date();
        dataFim.setDate(dataFim.getDate() - (i * 7));
        dataFim.setHours(23, 59, 59, 999);

        const dataInicio = new Date(dataFim);
        dataInicio.setDate(dataInicio.getDate() - 6);
        dataInicio.setHours(0, 0, 0, 0);

        labels.push(`Semana ${4 - i}`);

        const count = historico.filter(item => {
            const dataRegistro = new Date(item.dataRegistro);
            return dataRegistro >= dataInicio && dataRegistro <= dataFim;
        }).length;

        dados.push(count);
    }

    chartsInstances.chartSemana = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Containers',
                data: dados,
                backgroundColor: 'rgba(79, 195, 247, 0.2)',
                borderColor: 'rgba(79, 195, 247, 1)',
                borderWidth: 2,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

// ================= GRAFICO POR MES =================
function criarGraficoMes(historico) {
    const ctx = document.getElementById('chartMes');
    if (!ctx) return;

    const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const labels = [];
    const dados = [];

    for (let i = 5; i >= 0; i--) {
        const data = new Date();
        data.setMonth(data.getMonth() - i);
        const mes = data.getMonth();
        const ano = data.getFullYear();

        labels.push(meses[mes]);

        const count = historico.filter(item => {
            const dataRegistro = new Date(item.dataRegistro);
            return dataRegistro.getMonth() === mes && dataRegistro.getFullYear() === ano;
        }).length;

        dados.push(count);
    }

    chartsInstances.chartMes = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Containers',
                data: dados,
                backgroundColor: 'rgba(102, 126, 234, 0.8)',
                borderColor: 'rgba(102, 126, 234, 1)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

// ================= GRÁFICO POR DOCA =================
function criarGraficoDoca(historico) {
    const ctx = document.getElementById('chartDoca');
    if (!ctx) return;

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const docas = ['1', '2', '3'];
    const dados = [];

    docas.forEach(doca => {
        const count = historico.filter(item => {
            const dataRegistro = new Date(item.dataRegistro);
            dataRegistro.setHours(0, 0, 0, 0);
            return item.doca === doca && dataRegistro.getTime() === hoje.getTime();
        }).length;
        dados.push(count);
    });

    chartsInstances.chartDoca = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Doca 1', 'Doca 2', 'Doca 3'],
            datasets: [{
                label: 'Containers',
                data: dados,
                backgroundColor: [
                    'rgba(102, 126, 234, 0.8)',
                    'rgba(17, 153, 142, 0.8)',
                    'rgba(240, 147, 251, 0.8)'
                ],
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true
        }
    });
}

// ================= GRÁFICO TOP RESPONSÁVEIS =================
function criarGraficoResponsaveis(historico) {
    const ctx = document.getElementById('chartResponsaveis');
    if (!ctx) return;

    const mesAtual = new Date().getMonth();
    const anoAtual = new Date().getFullYear();

    const historicoMes = historico.filter(item => {
        const data = new Date(item.dataRegistro);
        return data.getMonth() === mesAtual && data.getFullYear() === anoAtual;
    });

    const ranking = {};
    historicoMes.forEach(item => {
        const resp = item.responsavel || 'N/A';
        ranking[resp] = (ranking[resp] || 0) + 1;
    });

    const ordenado = Object.entries(ranking)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    const labels = ordenado.map(item => item[0]);
    const dados = ordenado.map(item => item[1]);

    chartsInstances.chartResponsaveis = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Containers',
                data: dados,
                backgroundColor: 'rgba(0, 70, 155, 0.8)',
                borderColor: 'rgba(0, 70, 155, 1)',
                borderWidth: 1
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: true,
            scales: {
                x: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

// ================= GRÁFICO TOP TRANSPORTADORAS =================
function criarGraficoTransportadoras(historico) {
    const ctx = document.getElementById('chartTransportadoras');
    if (!ctx) return;

    const mesAtual = new Date().getMonth();
    const anoAtual = new Date().getFullYear();

    const historicoMes = historico.filter(item => {
        const data = new Date(item.dataRegistro);
        return data.getMonth() === mesAtual && data.getFullYear() === anoAtual;
    });

    const ranking = {};
    historicoMes.forEach(item => {
        const transp = item.transportadora || 'N/A';
        if (transp !== '-') {
            ranking[transp] = (ranking[transp] || 0) + 1;
        }
    });

    const ordenado = Object.entries(ranking)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    const labels = ordenado.map(item => item[0]);
    const dados = ordenado.map(item => item[1]);

    chartsInstances.chartTransportadoras = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Containers',
                data: dados,
                backgroundColor: 'rgba(17, 153, 142, 0.8)',
                borderColor: 'rgba(17, 153, 142, 1)',
                borderWidth: 1
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: true,
            scales: {
                x: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}


// ================= RELATÓRIO NIL POR PERÍODO =================
function abrirModalRelatorio() {
    if (!validarPermissaoAdmin()) {
        alert('Apenas ADMIN pode gerar relatórios.');
        return;
    }
    const modal = document.getElementById('modalRelatorio');
    if (modal) {
        modal.style.display = 'flex';
        // Define a data de hoje (local) como padrão nos dois campos
        const hojeObj = new Date();
        const ano = hojeObj.getFullYear();
        const mes = String(hojeObj.getMonth() + 1).padStart(2, '0');
        const dia = String(hojeObj.getDate()).padStart(2, '0');
        const dataHojeStr = `${ano}-${mes}-${dia}`;

        document.getElementById('relatorioDataInicio').value = dataHojeStr;
        document.getElementById('relatorioDataFim').value = dataHojeStr;
    } else {
        alert('Modal de relatório não encontrado no HTML.');
    }
}

function fecharModalRelatorio() {
    const modal = document.getElementById('modalRelatorio');
    if (modal) modal.style.display = 'none';
}

function obterDataLocalISO(dataValor) {
    if (!dataValor) return '';
    // Se a string já estiver no formato YYYY-MM-DD
    if (typeof dataValor === 'string' && dataValor.length === 10 && dataValor.includes('-')) {
        return dataValor;
    }
    const d = new Date(dataValor);
    if (isNaN(d.getTime())) return '';
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
}

function gerarRelatorioPeriodo() {
    if (!validarPermissaoAdmin()) {
        alert('Apenas ADMIN pode gerar o relatório.');
        return;
    }

    const dataInicio = document.getElementById('relatorioDataInicio').value;
    const dataFim = document.getElementById('relatorioDataFim').value;

    if (!dataInicio || !dataFim) {
        alert('Por favor, selecione a data inicial e final.');
        return;
    }

    if (dataInicio > dataFim) {
        alert('A data inicial não pode ser maior que a data final.');
        return;
    }

    const historico = DB.obter('historico') || [];
    const previsoes = DB.obter('previsoesChegada') || [];

    // Filtra apenas os registros que estão dentro do período escolhido (comparando data local YYYY-MM-DD)
    const chegadasPeriodo = historico.filter(item => {
        const dataLocal = obterDataLocalISO(item.dataRegistro);
        return dataLocal >= dataInicio && dataLocal <= dataFim;
    });

    const previsoesPeriodo = previsoes.filter(item => {
        const dataBruta = item.dataRegistro || item.dataChegada || item.dataPrevisao || '';
        const dataLocal = obterDataLocalISO(dataBruta);
        return dataLocal >= dataInicio && dataLocal <= dataFim;
    });

    // Agrupar containers por data de registro
    const containersPorDia = {};
    chegadasPeriodo.forEach(item => {
        const dataLocal = obterDataLocalISO(item.dataRegistro);
        if (!containersPorDia[dataLocal]) {
            containersPorDia[dataLocal] = 0;
        }
        containersPorDia[dataLocal]++;
    });

    // Ordenar as datas
    const datas = Object.keys(containersPorDia).sort();
    const totalContainers = chegadasPeriodo.length;

    // Formatar tabela de resumo por dia
    const tabelaResumo = datas.map(data => {
        const dataFmt = new Date(data + 'T12:00:00').toLocaleDateString('pt-BR');
        const quantidade = containersPorDia[data];
        return `<tr><td style="font-weight: bold;">${dataFmt}</td><td style="text-align: center; font-weight: bold;">${quantidade}</td></tr>`;
    }).join('');

    // Formata as datas para o título ficar bonito no PDF
    const dataInicioFmt = new Date(dataInicio + 'T12:00:00').toLocaleDateString('pt-BR');
    const dataFimFmt = new Date(dataFim + 'T12:00:00').toLocaleDateString('pt-BR');
    const tituloPeriodo = dataInicio === dataFim ? dataInicioFmt : `de ${dataInicioFmt} até ${dataFimFmt}`;

    const w = window.open('', '_blank');
    w.document.write(`
        <html><head><title>Relatório Logístico - ${tituloPeriodo}</title>
        <style>
            body { font-family: Arial, sans-serif; margin: 20px; color: #222; }
            h1, h2 { color: #00469B; }
            h3 { color: #666; font-size: 14px; margin-top: 25px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
            th, td { border: 1px solid #ccc; padding: 8px; font-size: 12px; }
            th { background: #f4f7fb; color: #00469B; font-weight: bold; }
            .resumo-table { width: 50%; }
            .resumo-table th { background: #e8f0fa; }
            .total-row { background: #f0f8ff; font-weight: bold; }
            .total-row td { border-top: 2px solid #00469B; padding: 12px 8px; }
        </style></head><body>
        <h1>Relatório Logístico (${tituloPeriodo})</h1>
        
        <h2>Resumo de Containers por Data</h2>
        <table class="resumo-table">
            <thead>
                <tr>
                    <th style="text-align: left;">Data</th>
                    <th style="text-align: center;">Quantidade</th>
                </tr>
            </thead>
            <tbody>
                ${tabelaResumo}
                <tr class="total-row">
                    <td>TOTAL</td>
                    <td style="text-align: center;">${totalContainers}</td>
                </tr>
            </tbody>
        </table>

        <h2>Detalhamento de Containers</h2>
        <table><thead><tr><th>Data</th><th>SJ</th><th>Container</th><th>CTE</th><th>Doca</th><th>Responsável</th><th>Hora Início</th><th>Hora Final</th></tr></thead><tbody>
        ${chegadasPeriodo.map(r => `<tr><td>${new Date(r.dataRegistro).toLocaleDateString('pt-BR')}</td><td>${r.sj}</td><td>${r.container}</td><td>${r.cte}</td><td>${r.doca}</td><td>${r.responsavel || '-'}</td><td>${r.horaInicio || '-'}</td><td>${r.horaFinal || '-'}</td></tr>`).join('') || '<tr><td colspan="8">Sem registros de chegada no período.</td></tr>'}
        </tbody></table>
        
        <h2>Histórico/Previsões no período</h2>
        <table><thead><tr><th>Status</th><th>SJ</th><th>Container</th><th>Modal</th><th>Data</th><th>Hora</th></tr></thead><tbody>
        ${previsoesPeriodo.map(p => `<tr><td>${p.status || '-'}</td><td>${p.sj}</td><td>${p.container}</td><td>${p.modalImportacao || '-'}</td><td>${obterDataLocalISO(p.dataRegistro || p.dataChegada || p.dataPrevisao).split('-').reverse().join('/')}</td><td>${p.horaRegistro || '-'}</td></tr>`).join('') || '<tr><td colspan="6">Sem previsões/histórico no período.</td></tr>'}
        </tbody></table>
        <script>
            setTimeout(() => window.print(), 500);
        </script>
        </body></html>
    `);
    w.document.close();
    fecharModalRelatorio();
}
