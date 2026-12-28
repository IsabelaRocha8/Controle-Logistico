// ================= INICIALIZAR DASHBOARD OPERADOR =================
document.addEventListener('DOMContentLoaded', async function() {
    if (window.DB && window.DB.init) {
        await window.DB.init();
    }

    carregarDashboardOperador();
    adicionarConversaoMaiusculo('responsavelChegada');
    adicionarConversaoMaiusculo('cteChegada');

    document.addEventListener('click', function(e) {
        const botao = e.target.closest('.btn-registrar');
        if (!botao) return;

        const id = botao.dataset.id;
        if (!id) return;

        abrirModalRegistro(id);
    });

    window.addEventListener('storage', function(event) {
        if (event.key === 'previsoesChegada') {
            carregarDashboardOperador();
        }
    });

    window.addEventListener('focus', carregarDashboardOperador);
    setInterval(carregarDashboardOperador, 5000);
});


function gerarIdUnico() {
    return crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).substring(2, 10));
}

function formatarDataParaDia(valor) {
    if (!valor) return '';

    if (typeof valor === 'string') {
        const texto = valor.trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(texto)) {
            return texto.slice(0, 10);
        }
    }

    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) return '';
    return data.toISOString().split('T')[0];
}

function obterPendentesComPrevisao(previsoes) {
    const historico = window.DB?.obter('historico') || [];
    const containersNoHistorico = new Set(
        historico
            .map(item => (item?.container || '').toString().trim().toUpperCase())
            .filter(Boolean)
    );

    return previsoes
        .filter(item => {
            const status = (item?.status || '').toString().trim().toUpperCase();
            const container = (item?.container || '').toString().trim().toUpperCase();
            return status !== 'CHEGOU' && status !== 'CANCELADO' && !containersNoHistorico.has(container);
        })
        .sort((a, b) => {
            const dataA = a?.dataPrevisao ? new Date(a.dataPrevisao).getTime() : Number.MAX_SAFE_INTEGER;
            const dataB = b?.dataPrevisao ? new Date(b.dataPrevisao).getTime() : Number.MAX_SAFE_INTEGER;
            return dataA - dataB;
        });
}

// ================= FILTRAR CONTAINER MAIS DEMORADO =================
function filtrarContainerMaisDemorado(pendentes) {
    if (pendentes.length === 0) return pendentes;
    
    // Encontrar o container mais atrasado (com a data de previsão mais antiga)
    let maisDemorado = null;
    let maiorAtraso = -Infinity;
    let indiceMaisDemorado = -1;
    
    pendentes.forEach((item, index) => {
        const dataPrevisao = item?.dataPrevisao ? new Date(item.dataPrevisao) : new Date();
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);
        
        const diasAtraso = Math.floor((hoje - dataPrevisao) / (1000 * 60 * 60 * 24));
        
        if (diasAtraso > maiorAtraso) {
            maiorAtraso = diasAtraso;
            maisDemorado = item;
            indiceMaisDemorado = index;
        }
    });
    
    // Remover o container mais demorado da lista
    if (indiceMaisDemorado !== -1) {
        return pendentes.filter((_, index) => index !== indiceMaisDemorado);
    }
    
    return pendentes;
}

// ================= CARREGAR DASHBOARD OPERADOR =================
function carregarDashboardOperador() {
    const previsoes = window.DB?.obter('previsoesChegada') || [];
    let atualizarIds = false;

    previsoes.forEach(item => {
        if (!item.id) {
            item.id = gerarIdUnico();
            atualizarIds = true;
        }
    });

    const hojeStr = new Date().toISOString().split('T')[0];

    // Calcular KPIs
    let atrasados = 0;
    let cadastradosHoje = 0;
    let previstos = 0;

    previsoes.forEach(item => {
        const dataRegistroFormatada = formatarDataParaDia(item.dataRegistro || item.dataCadastro || item.dataCriacao);
        if (dataRegistroFormatada === hojeStr) {
            cadastradosHoje++;
        }
    });

    const pendentes = obterPendentesComPrevisao(previsoes);

    pendentes.forEach(item => {
        previstos++;
        const classificacao = classificarPrevisao(item.dataPrevisao);
        if (classificacao === 'ATRASADO') {
            atrasados++;
        }
    });

    document.getElementById('totalAtrasados').textContent = atrasados;
    document.getElementById('totalChegados').textContent = cadastradosHoje;
    document.getElementById('totalPrevistos').textContent = previstos;
    
    // Exibir containers pendentes com previsão de chegada cadastrada (excluindo o mais demorado)
    const pendentesSemMaisDemorado = filtrarContainerMaisDemorado(pendentes);
    exibirContainersPendentes(pendentesSemMaisDemorado);
}

// ================= EXIBIR CONTAINERS PENDENTES =================
function exibirContainersPendentes(dados) {
    const container = document.getElementById('containerCards');
    
    if (dados.length === 0) {
        container.innerHTML = '<div class="no-data-card">Nenhum container pendente</div>';
        return;
    }
    
    container.innerHTML = '';
    
    dados.forEach((item, index) => {
        const classificacao = classificarPrevisao(item.dataPrevisao);
        const badgeClass = classificacao === 'ATRASADO' ? 'badge-atrasado' : 
                          classificacao === 'EM DIA' ? 'badge-em-dia' : 'badge-adiantado';
        const status = (item.status || 'PENDENTE').toString().toUpperCase();
        const statusBadgeClass = status === 'CHEGOU' ? 'badge-chegou' : 'badge-previsto';
        
        const dataPrevisaoFormatada = item.dataPrevisao
            ? new Date(item.dataPrevisao + 'T00:00:00').toLocaleDateString('pt-BR')
            : '-';
        
        const card = document.createElement('div');
        card.className = 'container-card';
        
        card.innerHTML = `
            <div class="container-card-header">
                <div class="container-card-badges">
                    <span class="badge ${statusBadgeClass}">${status}</span>
                    <span class="badge ${badgeClass}">${classificacao}</span>
                </div>
            </div>
            <div class="container-card-body">
                <div class="container-card-info">
                    <i class="fas fa-box"></i>
                    <div>
                        <span class="info-label">Container</span>
                        <span class="info-value">${item.container || '-'}</span>
                    </div>
                </div>
                <div class="container-card-info">
                    <i class="fas fa-file-alt"></i>
                    <div>
                        <span class="info-label">SJ</span>
                        <span class="info-value">${item.sj || '-'}</span>
                    </div>
                </div>
                <div class="container-card-info">
                    <i class="fas fa-cube"></i>
                    <div>
                        <span class="info-label">Conteúdo</span>
                        <span class="info-value">${item.conteudo || '-'}</span>
                    </div>
                </div>
                <div class="container-card-info">
                    <i class="fas fa-truck"></i>
                    <div>
                        <span class="info-label">Transportadora</span>
                        <span class="info-value">${item.transportadora || '-'}</span>
                    </div>
                </div>
                <div class="container-card-info">
                    <i class="fas fa-calendar-alt"></i>
                    <div>
                        <span class="info-label">Data Previsão</span>
                        <span class="info-value">${dataPrevisaoFormatada}</span>
                    </div>
                </div>
            </div>
            <div class="container-card-footer">
                <button type="button" class="btn-card-action btn-registrar" data-id="${item.id}">
                    <i class="fas fa-truck-loading"></i> Registrar Chegada
                </button>
            </div>
        `;
        
        container.appendChild(card);
    });
}

// ================= ABRIR MODAL CHEGADA =================
function abrirModalRegistro(id) {
    if (!id) return;

    const previsoes = window.DB?.obter('previsoesChegada') || [];
    const previsao = previsoes.find(item => String(item.id) === String(id));
    if (!previsao) return;

    const modal = document.getElementById('modalRegistrarChegada');
    if (modal) {
        modal.dataset.selectedId = String(id);
    }

    document.getElementById('modalContainer').textContent = previsao.container;
    document.getElementById('modalSJ').textContent = previsao.sj;

    // Limpar campos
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

// ================= FECHAR MODAL =================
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

// ================= CONFIRMAR CHEGADA =================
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
    const itemIndex = previsoes.findIndex(item => String(item.id) === String(selectedId));
    const item = itemIndex >= 0 ? previsoes[itemIndex] : null;
    if (!item) return;

    const agora = new Date();
    const modalidade = (item.conteudo && item.conteudo.toUpperCase().includes('AIR')) ? 'Aéreo' : 'Marítimo';

    try {
        if (!(window.DB && window.DB.registrarChegada)) {
            throw new Error('Serviço de registro de chegada indisponível.');
        }

        await window.DB.registrarChegada({
            sj: (item.sj || '').toString().trim().toUpperCase(),
            container: (item.container || '').toString().trim().toUpperCase(),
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
        });

        fecharModalChegada();

        // Recarregar dados para garantir sincronia com banco/histórico
        if (window.DB && window.DB.init) {
            await window.DB.init();
        }
        carregarDashboardOperador();

    } catch (error) {
        console.error("Erro ao registrar chegada:", error);
        const mensagemFalha = error?.message || 'Erro ao salvar no sistema. Tente novamente.';
        mensagemErro.textContent = mensagemFalha;
        mensagemErro.classList.add('show');
        exibirModalFeedbackChegada('erro', mensagemFalha);
        return;
    }

    exibirModalFeedbackChegada('sucesso', 'A chegada do container foi registrada no sistema.');

    setTimeout(() => {
        window.location.href = 'historico.html';
    }, 900);
}

// ================= CALCULAR TEMPO MINUTOS =================
function calcularTempoMinutos(horaInicio, horaFinal) {
    if (!horaInicio || !horaFinal) return 0;
    const [horaIni, minIni] = horaInicio.split(':').map(Number);
    const [horaFim, minFim] = horaFinal.split(':').map(Number);
    const minutosInicio = horaIni * 60 + minIni;
    const minutosFinal = horaFim * 60 + minFim;
    return Math.max(0, minutosFinal - minutosInicio);
}

// ================= CALCULAR TEMPO FORMATADO =================
function calcularTempoFormatado(horaInicio, horaFinal) {
    const minutos = calcularTempoMinutos(horaInicio, horaFinal);
    const horas = Math.floor(minutos / 60);
    const mins = minutos % 60;
    return `${String(horas).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}
