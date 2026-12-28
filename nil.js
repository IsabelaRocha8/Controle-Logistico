// ================= VARIÁVEL GLOBAL PARA ARMAZENAR REGISTROS =================
let registrosDescarregamento = [];

// ================= BUSCAR SJ =================
// ================= BUSCAR SJ =================
function buscarSJ() {
    const sj = formatarMaiusculo(document.getElementById('inputSJ').value);
    const mensagem = document.getElementById('mensagemBusca');
    
    mensagem.textContent = '';
    mensagem.className = 'search-message';
    
    if (!sj) {
        mensagem.textContent = 'Digite o número da SJ para buscar!';
        mensagem.classList.add('error');
        return;
    }
    
    // Buscar no histórico
    const historico = window.DB?.obter('historico') || [];
    
    // ALTERAÇÃO: Usar .filter() para pegar TODOS os registros com essa SJ
    const registros = historico.filter(item => item.sj === sj);
    
    if (registros.length === 0) {
        mensagem.textContent = 'SJ não encontrada no sistema!';
        mensagem.classList.add('error');
        document.getElementById('nilFormulario').style.display = 'none';
        return;
    }
    
    mensagem.textContent = 'SJ encontrada! Preencha os dados adicionais e gere a NIL.';
    mensagem.classList.add('success');
    
    // Armazenar registros para uso posterior
    registrosDescarregamento = registros;
    
    // Utilizar o primeiro registro como base para dados gerais
    const registroBase = registros[0];
    
    // Preencher formulário com os dados base
    preencherFormulario(registroBase, registros);
    
    // Preencher a tabela de descarregamento com todos os registros
    preencherTabelaDescarregamento(registros);
    
    document.getElementById('nilFormulario').style.display = 'block';
    
    // Verificar permissão e controlar botão imprimir
    controlarBotaoImprimir();
    
    // Renderizar histórico de impressões
    renderizarHistoricoImpressao();
}
// ================= PREENCHER FORMULÁRIO =================
function preencherFormulario(registro, registros = [registro]) {
    document.getElementById('processoSJ').value = registro.sj;
    const transportadoras = [...new Map(
        registros
            .map(item => String(item.transportadora || '').trim())
            .filter(Boolean)
            .map(nome => [nome.toLocaleUpperCase('pt-BR'), nome])
    ).values()];
    document.getElementById('transportadora').value = transportadoras.join(', ');

    const responsaveis = [...new Map(
        registros
            .flatMap(item => String(item.responsavel || '').split(/[;,]/))
            .map(nome => nome.trim())
            .filter(Boolean)
            .map(nome => [nome.toLocaleUpperCase('pt-BR'), nome])
    ).values()];
    document.getElementById('responsaveisDescarregamento').value = responsaveis.join(', ');
    
    // Data do primeiro lançamento
    const dataRegistro = new Date(registro.dataRegistro);
    const dataFormatada = dataRegistro.toLocaleDateString('pt-BR');
    const horaInicio = registro.horaInicio;
    const horaFinal = registro.horaFinal;
    document.getElementById('dataPrimeiroLancamento').value = `${dataFormatada} (${horaInicio} - ${horaFinal})`;
    
    const primeiraDataRegistro = registros
        .map(item => obterDataRegistroISO(item.dataRegistro))
        .filter(Boolean)
        .sort()[0] || '';
    document.getElementById('dataConferencia').value = primeiraDataRegistro;
    
    // Adicionar conversão automática para maiúsculo nos campos editáveis
    adicionarConversaoMaiusculoNIL();
}

function obterDataRegistroISO(valor) {
    const texto = String(valor || '').trim();
    if (!texto) return null;

    const validarData = (ano, mes, dia) => {
        const data = new Date(Date.UTC(ano, mes - 1, dia));
        if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) {
            return null;
        }
        return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    };

    const dataISO = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dataISO) {
        return validarData(Number(dataISO[1]), Number(dataISO[2]), Number(dataISO[3]));
    }

    const dataBR = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (dataBR) {
        return validarData(Number(dataBR[3]), Number(dataBR[2]), Number(dataBR[1]));
    }

    const data = new Date(texto);
    return Number.isNaN(data.getTime()) ? null : data.toISOString().slice(0, 10);
}

// ================= PREENCHER TABELA DESCARREGAMENTO =================
function preencherTabelaDescarregamento(registros) {
    // Encontrar todos os inputs da tabela de descarregamento
    const todosTabelasNIL = document.querySelectorAll('table.nil-table');
    let tabelaDescarregamento = null;
    
    // Procurar pela tabela que contém o cabeçalho "INFORMAÇÕES DESCARREGAMENTO"
    for (let i = 0; i < todosTabelasNIL.length; i++) {
        const textoTabela = todosTabelasNIL[i].textContent;
        if (textoTabela.includes('INFORMAÇÕES DESCARREGAMENTO') && textoTabela.includes('Nº CONTAINER')) {
            tabelaDescarregamento = todosTabelasNIL[i];
            break;
        }
    }
    
    if (!tabelaDescarregamento) {
        console.error('Tabela de descarregamento não encontrada');
        return;
    }
    
    const linhas = Array.from(tabelaDescarregamento.querySelectorAll('tr'));
    
    // Encontrar o índice da linha de cabeçalho (contém "Nº CONTAINER")
    let indiceLinhaHeader = -1;
    for (let i = 0; i < linhas.length; i++) {
        if (linhas[i].textContent.includes('Nº CONTAINER')) {
            indiceLinhaHeader = i;
            break;
        }
    }
    
    if (indiceLinhaHeader === -1) {
        console.error('Linha de cabeçalho não encontrada');
        return;
    }
    
    const linhaModelo = linhas[indiceLinhaHeader + 1];
    if (!linhaModelo) {
        console.error('Linha modelo da tabela de descarregamento não encontrada');
        return;
    }

    const indiceQuantidadeCaixa = Array.from(linhas[indiceLinhaHeader].cells)
        .findIndex(celula => celula.textContent.includes('QTDE. CAIXA'));
    if (indiceQuantidadeCaixa !== -1) {
        linhas[indiceLinhaHeader].deleteCell(indiceQuantidadeCaixa);
        linhas[indiceLinhaHeader - 1].cells[0].colSpan -= 1;
        for (let i = indiceLinhaHeader + 1; i < linhas.length; i++) {
            linhas[i].deleteCell(indiceQuantidadeCaixa);
        }
    }

    const linhaModeloSemQuantidade = linhaModelo.cloneNode(true);
    linhas.slice(indiceLinhaHeader + 1).forEach(linha => linha.remove());

    registros.forEach((registro, index) => {
        const linha = linhaModeloSemQuantidade.cloneNode(true);
        linha.cells[0].textContent = String(index + 1);
        linha.cells[1].querySelector('input').value = registro.container || '';
        linha.cells[2].querySelector('input').value = registro.cte || '';
        linha.cells[3].querySelector('input').value = registro.horaInicio || '';
        linha.cells[4].querySelector('input').value = registro.horaFinal || '';
        linha.cells[5].querySelector('input').value = '';
        linhas[indiceLinhaHeader].parentElement.appendChild(linha);
    });
}

// ================= CONTROLAR BOTÃO IMPRIMIR =================
function controlarBotaoImprimir() {
    const btnImprimir = document.querySelector('.btn-primary[onclick="imprimirNIL()"]');
    const perfil = String(localStorage.getItem('perfilUsuario') || '').trim().toUpperCase();
    const podeImprimir = ['ADMIN', 'VISUALIZADOR', 'IMPORTACAO'].includes(perfil);
    
    if (!btnImprimir) return;
    
    if (!podeImprimir) {
        btnImprimir.disabled = true;
        btnImprimir.style.opacity = '0.5';
        btnImprimir.style.cursor = 'not-allowed';
        btnImprimir.title = 'Perfil sem permissão para imprimir NIL.';
        
        let avisoDiv = document.getElementById('avisoPermissao');
        if (!avisoDiv) {
            avisoDiv = document.createElement('div');
            avisoDiv.id = 'avisoPermissao';
            avisoDiv.className = 'search-message info';
            avisoDiv.style.marginTop = '20px';
            avisoDiv.textContent = 'Seu perfil não possui permissão para imprimir NIL.';
            btnImprimir.parentElement.insertBefore(avisoDiv, btnImprimir.parentElement.firstChild);
        }
    } else {
        btnImprimir.disabled = false;
        btnImprimir.style.opacity = '1';
        btnImprimir.style.cursor = 'pointer';
        btnImprimir.title = '';
        
        const avisoDiv = document.getElementById('avisoPermissao');
        if (avisoDiv) avisoDiv.remove();
    }
}

// ================= ADICIONAR CONVERSÃO MAIÚSCULO NIL =================
function adicionarConversaoMaiusculoNIL() {
    const camposTexto = [
        'liderAnalista',
        'transportadora',
        'produto',
        'conferencia',
        'codigoOcorrencia',
        'descricaoOcorrencia',
        'observacoes'
    ];
    
    camposTexto.forEach(campoId => {
        const element = document.getElementById(campoId);
        if (element && !element.dataset.maiusculoAdicionado) {
            element.addEventListener('input', function(e) {
                const start = e.target.selectionStart;
                const end = e.target.selectionEnd;
                e.target.value = e.target.value.toUpperCase();
                e.target.setSelectionRange(start, end);
            });
            element.dataset.maiusculoAdicionado = 'true';
        }
    });
}

// ================= GERAR NIL =================
function gerarNIL() {
    const sj = document.getElementById('processoSJ').value;
    
    if (!sj) {
        alert('Busque uma SJ primeiro!');
        return;
    }
    
    // Validar campos obrigatórios
    const liderAnalista = formatarMaiusculo(document.getElementById('liderAnalista').value);
    const dataConferencia = document.getElementById('dataConferencia').value;
    
    if (!liderAnalista || !dataConferencia) {
        alert('Preencha todos os campos obrigatórios!');
        return;
    }
    
    const usuarioLogado = localStorage.getItem('usuarioLogado') || 'ADMIN';

    const nilData = {
        sj: sj,
        dataGeracao: new Date().toISOString(),
        status: 'Gerado',
        liderAnalista: liderAnalista,
        dataConferencia: dataConferencia,
        transportadora: formatarMaiusculo(document.getElementById('transportadora').value),
        produto: formatarMaiusculo(document.getElementById('produto').value),
        conferencia: formatarMaiusculo(document.getElementById('conferencia').value),
        codigoOcorrencia: formatarMaiusculo(document.getElementById('codigoOcorrencia').value),
        qtdFaturada: document.getElementById('qtdFaturada').value,
        qtdFisica: document.getElementById('qtdFisica').value,
        descricaoOcorrencia: formatarMaiusculo(document.getElementById('descricaoOcorrencia').value),
        registroFoto: document.getElementById('registroFoto').value,
        divulgacao: document.getElementById('divulgacao').value,
        observacoes: formatarMaiusculo(document.getElementById('observacoes').value),
        usuario: usuarioLogado.toUpperCase()
    };
    
    // Verificar se já existe
    if (window.DB && typeof DB.adicionarNil === "function") {
        DB.adicionarNil(nilData).catch(() => {
            console.error("Falha ao registrar NIL no banco (API /nils).");
        });
    }
    
    alert('NIL gerado com sucesso!');
}

// ================= IMPRIMIR NIL =================
function imprimirNIL() {
    const sj = document.getElementById('processoSJ').value;
    
    if (!sj) {
        alert('Busque uma SJ primeiro!');
        return;
    }
    
    // Coletar containers dos registros armazenados
    const container = registrosDescarregamento.length > 0 
        ? registrosDescarregamento.map(r => r.container).join(', ')
        : '';
    
    const perfil = String(localStorage.getItem('perfilUsuario') || '').trim().toUpperCase();
    if (!['ADMIN', 'VISUALIZADOR', 'IMPORTACAO'].includes(perfil)) {
        alert('Seu perfil não possui permissão para imprimir NIL.');
        return;
    }
    
    const usuarioLogado = localStorage.getItem('usuarioLogado') || 'ADMIN';
    const agora = new Date();
    const dataFormatada = agora.toLocaleDateString('pt-BR');
    const horaFormatada = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    
    // Preencher data de impressão no cabeçalho
    const dataImpressao = document.getElementById('dataImpressaoNIL');
    if (dataImpressao) {
        dataImpressao.textContent = `IMPRESSÃO: ${dataFormatada} ${horaFormatada}`;
    }
    
    const rodape = document.getElementById('rodapeImpressaoNIL');
    const textoRodape = document.getElementById('textoRodapeImpressaoNIL');
    
    if (rodape && textoRodape) {
        textoRodape.innerHTML = `Impresso por: ${usuarioLogado.toUpperCase()}<br>Data: ${dataFormatada}<br>Hora: ${horaFormatada}`;
        rodape.style.display = 'block';
    }
    
    registrarImpressaoNIL({ sj, container });
    
    setTimeout(() => {
        window.print();
        setTimeout(() => {
            if (rodape) rodape.style.display = 'none';
            renderizarHistoricoImpressao();
        }, 500);
    }, 100);
}

// ================= REGISTRAR IMPRESSÃO NIL =================
async function registrarImpressaoNIL(dados) {
    const usuarioLogado = localStorage.getItem('usuarioLogado') || 'ADMIN';
    const agora = new Date();
    
    const impressao = {
        sj: dados.sj,
        container: dados.container,
        usuario: usuarioLogado.toUpperCase(),
        data: agora.toLocaleDateString('pt-BR'),
        hora: agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        timestamp: agora.toISOString()
    };
    
    if (window.apiClient && typeof window.apiClient.createNilPrintHistory === 'function') {
        await window.apiClient.createNilPrintHistory({
            numeroNIL: `NIL-${dados.sj}`,
            sj: dados.sj,
            container: dados.container,
            usuario: impressao.usuario,
            data: impressao.data,
            hora: impressao.hora,
        });
    }
}

// ================= RENDERIZAR HISTÓRICO IMPRESSÃO =================
async function renderizarHistoricoImpressao() {
    let historicoImpressao = [];
    if (window.apiClient?.getNilPrintHistory) {
        const remoto = await window.apiClient.getNilPrintHistory();
        historicoImpressao = remoto.map(item => ({
            sj: item.referencia_sj,
            container: item.referencia_container,
            usuario: item.usuario,
            data: item.data,
            hora: item.hora,
            timestamp: item.created_at || `${item.data}T${item.hora}`,
        }));
    }
    const historicoOrdenado = historicoImpressao.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    let historicoDiv = document.getElementById('historicoImpressaoDiv');
    
    if (!historicoDiv) {
        historicoDiv = document.createElement('div');
        historicoDiv.id = 'historicoImpressaoDiv';
        historicoDiv.className = 'historico-impressao-section';
        
        const nilForm = document.getElementById('nilFormulario');
        const nilActions = nilForm.querySelector('.nil-actions');
        nilForm.insertBefore(historicoDiv, nilActions);
    }
    
    if (historicoOrdenado.length === 0) {
        historicoDiv.innerHTML = '';
        return;
    }
    
    let html = '<h3>Histórico de Impressões</h3>';
    html += '<table class="historico-impressao-table">';
    html += '<thead><tr><th>SJ</th><th>Container</th><th>Usuário</th><th>Data</th><th>Hora</th></tr></thead>';
    html += '<tbody>';
    
    historicoOrdenado.forEach(item => {
        html += `<tr>`;
        html += `<td>${item.sj}</td>`;
        html += `<td>${item.container}</td>`;
        html += `<td>${item.usuario}</td>`;
        html += `<td>${item.data}</td>`;
        html += `<td>${item.hora}</td>`;
        html += `</tr>`;
    });
    
    html += '</tbody></table>';
    historicoDiv.innerHTML = html;
}
