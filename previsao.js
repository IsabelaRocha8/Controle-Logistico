// =============================================================================
// CONTROLE LOGÍSTICO - PREVISÃO DE CHEGADA (VERSÃO FINAL CORRIGIDA)
// =============================================================================

let containersAdicionados = [];
let filtroAtivo = false;
let previsaoParaExcluir = null;

function gerarIdUnico() {
    return crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).substring(2, 10));
}

document.addEventListener('DOMContentLoaded', async function() {
    if (window.DB?.init) {
        try {
            await window.DB.init();
        } catch (err) {
            console.error('Erro ao carregar dados de previsão:', err);
        }
    }

    const form = document.getElementById('formPrevisao');
    if (form) {
        form.addEventListener('submit', function(e) {
            e.preventDefault();
            salvarPrevisao();
        });
        
        // Conversão automática para maiúsculas
        const campos = [
            'sjPrevisao', 'conteudoPrevisao', 'containerPrevisao', 
            'transportadoraPrevisao', 'filtroSJ', 'filtroContainer', 
            'responsavelChegada', 'cteChegada'
        ];
        
        campos.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', function(e) {
                    const start = e.target.selectionStart;
                    const end = e.target.selectionEnd;
                    e.target.value = e.target.value.toUpperCase();
                    e.target.setSelectionRange(start, end);
                });
            }
        });
        
        carregarKPIsPrevisao();
        carregarContainerCards();
        verificarPermissoesCadastro();
        configurarCampoModal();

        document.addEventListener('click', function(e) {
            const botao = e.target.closest('.btn-registrar');
            if (!botao) return;

            const id = botao.dataset.id;
            if (!id) return;

            abrirModalRegistro(id);
        });
    }
});

// ================= REGRAS DE MODAL (AÉREO / MARÍTIMO) =================
function configurarCampoModal() {
    const perfil = obterPerfilPrevisao();
    const selectModal = document.getElementById('modalPrevisao');
    const inputContainer = document.getElementById('containerPrevisao');
    const hintContainer = document.getElementById('hintContainer');
    const inputConteudo = document.getElementById('conteudoPrevisao');
    const inputTransp = document.getElementById('transportadoraPrevisao');
    const labelConteudo = document.querySelector('label[for="conteudoPrevisao"]');
    const labelTransp = document.querySelector('label[for="transportadoraPrevisao"]');

    if (!perfilPodeGerenciarPrevisoes(perfil)) {
        return;
    }

    function validarFormatoSJ(sj) {
        return /^[A-Z]{2}[0-9]{4}\/[0-9]{2}$/.test(String(sj || '').trim().toUpperCase());
    }

    const aplicarRegrasModal = (modal) => {
        const isAereo = (modal === 'Aereo');

        if (isAereo) {
            inputContainer.removeAttribute('maxlength');
            if (hintContainer) hintContainer.textContent = 'Identificação livre (Aéreo)';
            inputConteudo.required = false;
            inputTransp.required = false;
            if (labelConteudo) labelConteudo.textContent = 'CONTEÚDO';
            if (labelTransp) labelTransp.textContent = 'TRANSPORTADORA';
        } else {
            inputContainer.setAttribute('maxlength', '11');
            if (hintContainer) hintContainer.textContent = 'Formato ISO 6346: AAAA9999999';
            inputConteudo.required = true;
            inputTransp.required = true;
            if (labelConteudo) labelConteudo.textContent = 'CONTEÚDO *';
            if (labelTransp) labelTransp.textContent = 'TRANSPORTADORA *';
        }
    };

    if (selectModal) {
        selectModal.addEventListener('change', function() {
            aplicarRegrasModal(this.value);
        });

        aplicarRegrasModal(selectModal.value);
    }
}

function configurarObrigatoriedade() {
    const selectModal = document.getElementById('modalPrevisao');
    if (!selectModal) return;
    selectModal.dispatchEvent(new Event('change'));
}

// ================= GESTÃO DE LISTA =================
function adicionarContainer() {
    const input = document.getElementById('containerPrevisao');
    const container = input.value.toUpperCase().trim();
    const modal = document.getElementById('modalPrevisao')?.value;

    if (!container) return;

    if (modal === 'Maritimo' || !modal) {
        if (container.length !== 11) {
            alert("Contentor marítimo deve ter 11 caracteres.");
            return;
        }
    }

    if (containersAdicionados.includes(container)) {
        alert("Este container já está na lista.");
        return;
    }

    containersAdicionados.push(container);
    input.value = '';
    input.focus();
    atualizarListaContainers();
}

function atualizarListaContainers() {
    const lista = document.getElementById('listaContainers');
    if (!lista) return;
    lista.innerHTML = containersAdicionados.map((c, i) => `
        <span style="background:#E6F0FA; padding:5px 10px; border-radius:4px; border:1px solid #00469B; display:inline-flex; align-items:center; gap:8px; margin:4px;">
            ${c} <i class="fas fa-times" style="cursor:pointer; color:red;" onclick="removerContainer(${i})"></i>
        </span>
    `).join('');
}

function removerContainer(index) {
    containersAdicionados.splice(index, 1);
    atualizarListaContainers();
}

// ================= SALVAMENTO (CORREÇÃO DE DATA E HORA) =================
async function salvarPrevisao() {
    const modal = document.getElementById('modalPrevisao').value;
    const sj = document.getElementById('sjPrevisao').value.toUpperCase();
    const conteudo = document.getElementById('conteudoPrevisao').value.toUpperCase();
    const transportadora = document.getElementById('transportadoraPrevisao').value.toUpperCase();
    const dataPrev = document.getElementById('dataPrevisao').value;
    
    const msgErro = document.getElementById('mensagemErroPrevisao');
    const msgSucesso = document.getElementById('mensagemSucessoPrevisao');

    if (!validarFormatoSJ(sj)) {
        msgErro.textContent = 'SJ inválido! Use 2 letras iniciais e 9 caracteres (ex: SJ1441/26).';
        msgErro.classList.add('show');
        return;
    }

    if (containersAdicionados.length === 0) {
        msgErro.textContent = "Adicione pelo menos um container.";
        msgErro.classList.add('show');
        return;
    }

    const agora = new Date();
    const dataHoje = agora.toISOString().split('T')[0];
    const horaAgora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const payload = containersAdicionados.map(cont => ({
        id: gerarIdUnico(),
        status: 'PREVISTO',
        sj: sj,
        conteudo: conteudo || (modal === 'Aereo' ? 'CARGA AÉREA' : ''),
        container: cont,
        dataPrevisao: dataPrev,
        transportadora: transportadora || (modal === 'Aereo' ? 'N/A' : ''),
        usuario: (localStorage.getItem('usuarioLogado') || 'ADMIN').toUpperCase(),
        modalImportacao: modal,
        dataRegistro: dataHoje,
        horaRegistro: horaAgora
    }));

    try {
        for (const reg of payload) {
            await window.apiClient.createPrevisao(reg);
        }

        msgSucesso.textContent = "Salvo com sucesso!";
        msgSucesso.classList.add('show');
        setTimeout(() => location.reload(), 1500);
    } catch (err) {
        msgErro.textContent = "Erro: " + err.message;
        msgErro.classList.add('show');
    }
}

// ================= DASHBOARD =================
function carregarKPIsPrevisao() {
    const dados = window.DB?.obter('previsoesChegada') || [];
    const pendentes = obterPrevisoesPendentes(dados);
    const hoje = new Date().toISOString().split('T')[0];
    const atrasados = pendentes.filter(i => i.dataPrevisao < hoje).length;
    const hojeCount = pendentes.filter(i => i.dataPrevisao === hoje).length;

    if(document.getElementById('kpiAtrasados')) document.getElementById('kpiAtrasados').textContent = atrasados;
    if(document.getElementById('kpiHoje')) document.getElementById('kpiHoje').textContent = hojeCount;
}

function carregarContainerCards() {
    const dados = window.DB?.obter('previsoesChegada') || [];
    let atualizarIds = false;

    dados.forEach(item => {
        if (!item.id) {
            item.id = gerarIdUnico();
            atualizarIds = true;
        }
    });

    const pendentes = obterPrevisoesPendentes(dados);
    const containerUI = document.getElementById('containerCards');
    if (!containerUI) return;

    if (pendentes.length === 0) {
        containerUI.innerHTML = '<div class="no-data-card">Nenhuma previsão encontrada</div>';
        return;
    }

    containerUI.innerHTML = pendentes.map((item, index) => `
        <div class="container-card">
            <div class="container-card-header">
                <span class="badge badge-${item.status.toLowerCase()}">${item.status}</span>
                <span class="badge modal-tag">${item.modalImportacao || 'Marítimo'}</span>
            </div>
            <div class="container-card-body">
                <p><strong>Container:</strong> ${item.container}</p>
                <p><strong>SJ:</strong> ${item.sj}</p>
                <p><strong>Previsão:</strong> ${new Date(item.dataPrevisao + 'T00:00:00').toLocaleDateString('pt-BR')}</p>
            </div>
            <div class="container-card-footer">
                <button type="button" class="btn-card-action btn-registrar" data-id="${item.id}">
                    <i class="fas fa-truck-loading"></i> Registrar Chegada
                </button>
            </div>
        </div>
    `).join('');
}

function obterPrevisoesPendentes(previsoes) {
    const historico = window.DB?.obter('historico') || [];
    const containersNoHistorico = new Set(
        historico
            .map(item => (item?.container || '').toString().trim().toUpperCase())
            .filter(Boolean)
    );

    return previsoes.filter(item => {
        const status = (item?.status || '').toString().trim().toUpperCase();
        const container = (item?.container || '').toString().trim().toUpperCase();
        return status !== 'CHEGOU' && status !== 'CANCELADO' && !containersNoHistorico.has(container);
    });
}

function verificarPermissoesCadastro() {
    const perfil = obterPerfilPrevisao();
    const form = document.getElementById('formPrevisao');
    if (form) form.style.display = perfilPodeGerenciarPrevisoes(perfil) ? 'block' : 'none';
}

function obterPerfilPrevisao() {
    return String(localStorage.getItem('perfilUsuario') || '').trim().toUpperCase();
}

function perfilPodeGerenciarPrevisoes(perfil) {
    return ['ADMIN', 'OPERADOR', 'OPERADOR 2', 'IMPORTACAO'].includes(perfil);
}

// ================= REGISTRAR CHEGADA =================
function abrirModalRegistro(id) {
    if (!id) return;

    const previsoes = window.DB?.obter('previsoesChegada') || [];
    const previsao = previsoes.find(item => item.id === id);
    if (!previsao) return;

    const modal = document.getElementById('modalRegistrarChegada');
    if (modal) {
        modal.dataset.selectedId = id;
    }

    document.getElementById('modalContainer').textContent = previsao.container;
    document.getElementById('modalSJ').textContent = previsao.sj;

    document.getElementById('responsavelChegada').value = '';
    document.getElementById('cteChegada').value = '';
    document.getElementById('docaChegada').value = '';
    document.getElementById('horaInicioChegada').value = '';
    document.getElementById('horaFinalChegada').value = '';

    const mensagemErro = document.getElementById('mensagemErroChegada');
    if (mensagemErro) {
        mensagemErro.textContent = '';
        mensagemErro.classList.remove('show');
    }

    document.getElementById('modalRegistrarChegada').style.display = 'flex';
}

function fecharModalChegada() {
    const modal = document.getElementById('modalRegistrarChegada');
    if (modal) {
        modal.style.display = 'none';
        delete modal.dataset.selectedId;
    }
}

function exibirModalFeedbackChegada(tipo, mensagem) {
    const modal = document.getElementById('modalFeedbackChegada');
    const titulo = document.getElementById('feedbackChegadaTitulo');
    const texto = document.getElementById('feedbackChegadaMensagem');
    const content = modal?.querySelector('.modal-feedback-content');

    if (!modal || !titulo || !texto || !content) {
        alert(mensagem);
        return;
    }

    const isSucesso = tipo === 'sucesso';
    titulo.textContent = isSucesso ? 'Chegada registrada com sucesso!' : 'Falha ao registrar chegada';
    texto.textContent = mensagem;
    content.classList.toggle('feedback-success', isSucesso);
    content.classList.toggle('feedback-error', !isSucesso);
    modal.style.display = 'flex';
}

function fecharModalFeedbackChegada() {
    const modal = document.getElementById('modalFeedbackChegada');
    if (modal) modal.style.display = 'none';
}

async function confirmarChegada() {
    const modal = document.getElementById('modalRegistrarChegada');
    const selectedId = modal?.dataset.selectedId;
    if (!selectedId) return;

    const responsavel = formatarMaiusculo(document.getElementById('responsavelChegada').value);
    const cte = formatarMaiusculo(document.getElementById('cteChegada').value);
    const doca = document.getElementById('docaChegada').value;
    const horaInicio = document.getElementById('horaInicioChegada').value;
    const horaFinal = document.getElementById('horaFinalChegada').value;
    const mensagemErro = document.getElementById('mensagemErroChegada');

    if (!responsavel || !cte || !doca || !horaInicio || !horaFinal) {
        mensagemErro.textContent = 'Todos os campos são obrigatórios!';
        mensagemErro.classList.add('show');
        return;
    }

    const [horaIni, minIni] = horaInicio.split(':').map(Number);
    const [horaFim, minFim] = horaFinal.split(':').map(Number);
    const minutosInicio = horaIni * 60 + minIni;
    const minutosFinal = horaFim * 60 + minFim;

    if (minutosFinal <= minutosInicio) {
        mensagemErro.textContent = 'Hora Final deve ser maior que Hora Início!';
        mensagemErro.classList.add('show');
        return;
    }

    const previsoes = window.DB?.obter('previsoesChegada') || [];
    const itemIndex = previsoes.findIndex(item => item.id === selectedId);
    const item = itemIndex >= 0 ? previsoes[itemIndex] : null;
    if (!item) return;

    const agora = new Date();
    const modalidade = (item.modalImportacao === 'Aereo') ? 'Aéreo' : 'Marítimo';

    const payloadChegada = {
        sj: item.sj,
        container: item.container,
        cte,
        doca,
        horaInicio,
        horaFinal,
        responsavel,
        transportadora: item.transportadora || '-',
        modalidade,
        dataRegistro: agora.toISOString(),
        tempoMinutos: calcularTempoMinutos(horaInicio, horaFinal),
        tempoFormatado: calcularTempoFormatado(horaInicio, horaFinal)
    };

    try {
        if (typeof validarContainerDuplicado === 'function' &&
            validarContainerDuplicado(payloadChegada.container, payloadChegada.sj)) {
            const mensagem = 'Este container já está cadastrado para este mesmo processo SJ/ZJ!';
            mensagemErro.textContent = mensagem;
            mensagemErro.classList.add('show');
            exibirModalFeedbackChegada('erro', mensagem);
            return;
        }

        if (window.DB?.registrarChegada) {
            await window.DB.registrarChegada(payloadChegada);
        } else if (window.DB?.adicionarHistorico) {
            await window.DB.adicionarHistorico(payloadChegada);
            const hoje = agora.toISOString().split('T')[0];
            previsoes[itemIndex] = { ...item, status: 'CHEGOU', dataChegada: hoje, horaInicio, horaFinal, responsavel, cte, doca };
        } else {
            throw new Error('Integração de API indisponível.');
        }
    } catch (err) {
        const mensagemFalha = err?.message || 'Erro ao registrar chegada.';
        mensagemErro.textContent = mensagemFalha;
        mensagemErro.classList.add('show');
        exibirModalFeedbackChegada('erro', mensagemFalha);
        return;
    }

    fecharModalChegada();
    carregarKPIsPrevisao();
    carregarContainerCards();
    exibirModalFeedbackChegada('sucesso', 'A chegada do container foi registrada no sistema.');
}

function calcularTempoMinutos(horaInicio, horaFinal) {
    if (!horaInicio || !horaFinal) return 0;
    const [horaIni, minIni] = horaInicio.split(':').map(Number);
    const [horaFim, minFim] = horaFinal.split(':').map(Number);
    const minutosInicio = horaIni * 60 + minIni;
    const minutosFinal = horaFim * 60 + minFim;
    return Math.max(0, minutosFinal - minutosInicio);
}

function calcularTempoFormatado(horaInicio, horaFinal) {
    const minutos = calcularTempoMinutos(horaInicio, horaFinal);
    const horas = Math.floor(minutos / 60);
    const mins = minutos % 60;
    return `${String(horas).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}
