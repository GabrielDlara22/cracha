# Como contribuir

Obrigado pelo interesse! 🪪

1. Faça um fork e crie uma branch: `git checkout -b feat/fine-grained-password`
2. Rode `npm test`. **O teste da aula precisa continuar passando**: ele aplica a solução oficial de cada capítulo (em sequência) e confere que a missão é cumprida.
3. Capítulo novo? Ele precisa de `pages` (cada página com `title` e `html`), `quiz`, `mission.steps` (o passo a passo nas telas), `mission.tasks` (checagens de **resultado**: quem loga, quem acessa, qual GPO chega em quem), `mission.hints` e, em `src/lessons/scripts.js`, o `setup` e a `solution` em PowerShell.
4. Cmdlet novo? Declare em `CMDS` no `src/core/ps.js` com `params`, `pos` e `run`. Se ele mexe no AD, use os métodos do `Directory` (assim as telas e o PowerShell continuam iguais).
5. Use [Conventional Commits](https://www.conventionalcommits.org/pt-br/).

## Ideias

- Fine-Grained Password Policies (PSO)
- Delegação de controle (o RH resetando senha do RH)
- Lixeira do AD (AD Recycle Bin) e restauração de objetos apagados
- Segundo controlador de domínio e replicação
- Sites e serviços
- Modo "prova": missões sem dica e com tempo
