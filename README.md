# Vitae - Saúde, Dieta e Movimento

O **Vitae** é um diário de saúde web pensado para acompanhar peso corporal, alimentação, hidratação e treinos de forma integrada. Em vez de guardar informações soltas, o sistema transforma os registros do dia a dia em metas personalizadas, projeções de prazo e gráficos visuais.

---

## Acesso Online e Contas de Teste

* **Aplicação em produção:** https://vitae-kappa.vercel.app/
* **Conta para teste de ganho de peso:** `testeganhodepeso@gmail.com` | **Senha:** `123456`
* **Conta para teste de perda de peso:** `testeperdadepeso@gmail.com` | **Senha:** `123456`

---

## Arquitetura do Sistema

O projeto segue uma arquitetura modular no frontend integrada a um backend gerenciado na nuvem:

* **Frontend (JavaScript / ES6+ Modules, HTML5, CSS3 e Vite):** A interface e os motores de cálculo rodam no navegador com carregamento rápido via Vite. A organização separa estado global, utilitários de cálculo e gráficos em SVG, serviços de integração e páginas independentes (`dashboard`, `weight`, `nutrition`, `workouts` e `profile`), com suporte a tema claro e escuro.
* **Autenticação e API (Supabase):** Gerencia cadastro, login, confirmação de e-mail e sessões de usuário, expondo as operações de leitura e escrita de forma segura.
* **Banco de Dados Relacional (PostgreSQL):** Armazena perfis, registros de peso, tags, refeições, favoritos, consumo de água, fichas de treino, exercícios e histórico de sessões. Cada tabela utiliza **Row Level Security (RLS)** para garantir que o usuário acesse apenas os próprios dados.
* **Hospedagem e Deploy Contínuo (Vercel):** Publica a aplicação online com HTTPS e atualização automática a cada envio ao repositório.

---

## Métricas Utilizadas e Por Que Foram Escolhidas

O sistema calcula os indicadores com base nos dados do perfil e nos registros do usuário para evitar metas genéricas:

* **IMC (Índice de Massa Corporal):** Relaciona peso e altura ($\text{peso} / \text{altura}^2$).
  * *Por que usar:* Serve como triagem inicial rápida e ajuda a alertar quando um peso desejado fica fora da faixa saudável para a estatura informada, sugerindo um valor de referência.
* **TMB — Taxa Metabólica Basal (Mifflin-St Jeor):** Estima o gasto calórico em repouso considerando peso, altura, idade e sexo biológico.
  * *Por que usar:* É uma das equações mais consistentes para o dia a dia clínico e permite ajustar o ponto de partida conforme o perfil de cada pessoa.
* **GET / TDEE — Gasto Energético Total:** Multiplica a TMB pelo fator do nível de atividade física diária.
  * *Por que usar:* Representa melhor o gasto real diário do que olhar apenas para o repouso, servindo de base para definir superávit, manutenção ou déficit calórico.
* **Meta Calórica Diária com Trava de Segurança:**
  * *Ganhar peso:* adiciona um superávit moderado ($+350\text{ kcal}$) ao GET para favorecer ganho gradual sem excessos abruptos.
  * *Perder peso:* calcula o déficit a partir da meta de peso e do prazo escolhido (considerando $\approx 7.700\text{ kcal}$ por kg), limitando o déficit diário e respeitando pisos mínimos ($1.200\text{ kcal}$ para mulheres e $1.500\text{ kcal}$ para homens).
  * *Por que usar:* Evita cortes calóricos extremos ou prazos inviáveis, sugerindo datas mais seguras quando o ritmo exigido é agressivo demais.
* **Macronutrientes e Fibras:** Define proteínas por kg de peso (com valor maior na perda de peso para ajudar na retenção de massa magra), gorduras por kg de peso, carboidratos com as calorias restantes e fibras proporcionalmente às calorias.
  * *Por que usar:* Ajuda o usuário a não olhar apenas para calorias totais, mantendo equilíbrio na composição das refeições.
* **Hidratação Diária ($35\text{ ml}$ por kg):** Calcula a meta diária de água a partir do peso atual.
  * *Por que usar:* É uma regra prática e simples de acompanhar durante o dia para apoiar o funcionamento do organismo e a recuperação nos treinos.
* **Gasto Calórico nos Treinos (Força + Cardio ACSM):** Combina tempo de treino e volume total levantado ($\text{séries} \times \text{repetições} \times \text{carga}$) com equações de $\text{VO}_2$ para esteira ou caminhada (incluindo velocidade e inclinação).
  * *Por que usar:* Dá uma estimativa mais próxima do esforço real da sessão do que um valor fixo arbitrário.
* **Ritmo Semanal e Projeção de Dias:** Calcula a variação média por semana com base no histórico de pesagens e estima em quantos dias a meta pode ser alcançada se o ritmo continuar.
  * *Por que usar:* Mostra a tendência real ao longo do tempo em vez de depender de oscilações isoladas de um único dia.

---

## Passo a Passo para Usar o Aplicativo

1. **Entrar ou criar conta:** Acesse o link da aplicação, entre com uma conta existente ou crie uma nova. Se a confirmação de e-mail estiver ativa, clique no link enviado para o seu e-mail antes de prosseguir.
2. **Preencher o questionário inicial:** Informe data de nascimento, sexo biológico, altura, peso atual, nível de atividade e objetivo. Confira os alertas de peso ou data caso o sistema sugira ajustes.
3. **Acompanhar o Dashboard:** Veja no painel principal seu progresso de peso, ritmo semanal, calorias e água do dia, treino sugerido e resumo dos últimos 7 dias.
4. **Registrar o peso:** Na aba **Peso**, adicione novas medições com a data e uma tag de contexto (como *Em jejum* ou *Pós-treino*) para acompanhar a curva e a média semanal.
5. **Controlar alimentação e água:** Na aba **Alimentação**, navegue entre os dias, adicione alimentos nas refeições (ou use os favoritos), acompanhe macros e registre os mililitros de água ingeridos.
6. **Criar e executar treinos:** Na aba **Treinos**, monte suas fichas com séries, repetições, cargas e descanso. Inicie o treino para usar o timer de descanso, registre cardio ao final se quiser e consulte o histórico.
7. **Ajustar perfil e tema:** Na aba **Perfil**, atualize seus dados ou metas quando necessário (as metas diárias serão recalculadas) e alterne entre os modos claro e escuro.

---

## Como Rodar Localmente e Configurar o Supabase

Como as credenciais e os dados de produção não ficam expostos no repositório, quem for rodar o projeto na própria máquina deve criar um projeto gratuito no Supabase e aplicar a estrutura do banco.

### 1. Clonar e instalar dependências

```bash
git clone https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
cd SEU-REPOSITORIO
npm install
```

### 2. Criar o projeto e configurar o esquema no Supabase

1. Acesse https://supabase.com/ e crie um novo projeto.
2. Abra o **SQL Editor** no menu lateral do projeto.
3. Cole o script SQL do esquema do banco (`schema.sql`, se estiver no repositório) e clique em **Run** para criar as tabelas, políticas de segurança (RLS) e funções.
   * *Como baixar ou exportar o esquema direto do Supabase:* se você já possui um projeto configurado no Supabase e quer extrair o esquema de lá, pode usar o **Supabase CLI** conectado ao projeto (`supabase db dump --schema public -f schema.sql`) ou consultar a estrutura das tabelas diretamente no painel do Supabase.
4. Vá em **Project Settings** > **API** e copie a **Project URL** e a chave **`anon` (`public`)**.

### 3. Configurar variáveis de ambiente e iniciar

Crie um arquivo `.env` na raiz do projeto:

```env
VITE_SUPABASE_URL=COLE_AQUI_A_URL_DO_SEU_PROJETO_SUPABASE
VITE_SUPABASE_ANON_KEY=COLE_AQUI_A_CHAVE_ANON_DO_SUPABASE
```

Depois, rode:

```bash
npm run dev
```

---

## Capturas de Tela

> Substitua os caminhos abaixo pelos arquivos de imagem do seu projeto (ex.: `assets/01-dashboard.png`).

### Dashboard

![Dashboard](./assets/dashboard.png)

### Gerenciamento de Peso

![Gerenciamento de Peso](./assets/peso.png)

### Alimentação e Hidratação

![Alimentação e Hidratação](./assets/alimentacao.png)

### Treinos

![Treinos](./assets/treinos.png)

### Perfil e Tema

![Perfil e Tema](./assets/perfil.png)
