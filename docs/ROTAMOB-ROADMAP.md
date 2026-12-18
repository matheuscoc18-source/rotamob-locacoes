# RotaMob — plano de desenvolvimento

## Regras da entrega
- HTML existente, fotos nele, CSS, animações e navegação preservados.
- Trabalhar em branch; não fazer merge nem promover publicação de produção sem revisão.
- Repositório público: não guardar credenciais reais, documentos nem dados pessoais nele.
- Nenhuma disponibilidade, filial, foto de frota ou reserva é anunciada sem confirmação. Fotos do catálogo devem ser próprias/autorizadas e identificadas quando ilustrativas.
- A meta comercial de três modelos distintos por cidade só é atingida com unidades reais disponíveis.
- A presença de outra locadora pode servir ao planejamento de mercado, não comprova operação própria.

## Fases
1. Catálogo: API de leitura anônima restrita pelas políticas RLS existentes de modelos publicados, localidades ativas e estoque positivo. O endpoint não inclui URLs de fotos; o HTML conserva as imagens.
2. Frota: conferir modelos, cidade/UF, ponto autorizado de retirada, preços e quantidade real. Validar a meta de três modelos por cidade. Sem estoque, apresentar estado vazio transparente.
3. Interface: integrar o catálogo à API, sem alteração de CSS ou animação. Preservar avisos necessários e substituir texto obsoleto apenas quando a funcionalidade correspondente estiver implantada.
4. Operação: validar identidade da empresa, condições de locação, suporte, frota, política de privacidade e fluxo de atendimento antes de habilitar cadastros públicos. Usar autenticação gerenciada e não armazenar senhas no aplicativo.
5. Revisão administrativa: escopo e acesso autorizados, auditoria, tratamento de solicitações reais e status que reflitam a operação. Verificação documental e pagamentos permanecem fora desta entrega.
6. Testes e publicação: conferir RLS, estoque vazio, falhas da API, privacidade, dispositivos móveis e regressão do frontend; homologar antes de publicar.

## Fase 1: arquivos novos
- `api/catalog.mjs`: GET /api/catalog, filtro opcional `?state=MG`.
- `tests/catalog.test.mjs`: testes nativos de Node.js, sem dependências.
- `docs/ROTAMOB-ROADMAP.md`: este plano.

## Configuração para futura homologação
Configure no ambiente de homologação da Vercel:
- `SUPABASE_URL`: URL HTTPS do projeto Supabase.
- `SUPABASE_PUBLISHABLE_KEY`: chave com prefixo sb_publishable_, vinculada à RLS.
Não use service_role ou sb_secret_. Não grave valores no Git. Um ambiente de homologação dedicado é preferível; não cadastre dados reais em testes.

Executar a partir da raiz: `node --test tests/catalog.test.mjs`.
O endpoint responde 200 com cities: [] se não existir estoque elegível, 503 se sem configuração ou indisponível, 405 para métodos de escrita e 400 para filtros inválidos. Limite de segurança: 5.000 linhas consultadas por chamada; retorna erro, não dados incompletos, ao atingir esse teto. Não recebe dados pessoais.

Referências técnicas: https://vercel.com/docs/functions/runtimes/node-js e https://supabase.com/docs/guides/database/secure-data.
