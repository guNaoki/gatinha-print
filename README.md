# Gatinha

App para imprimir na mini impressora térmica de gatinho (modelo MX10, a do app Fun Print).

- Texto, foto e lista, com prévia em 3D e prévia do papel ponto a ponto
- Funciona no navegador (Chrome ou Edge, incluindo Android) e como app de janela no Windows
- Sem conta e sem anúncios; textos e fotos ficam no seu aparelho

## Usar no computador

Instale o `Gatinha_1.0.0_x64-setup.exe`, ligue a impressora e abra o app. Ele procura a gatinha sozinho.
Feche o Fun Print no celular antes: a impressora aceita uma conexão por vez.

## Desenvolvimento

Precisa de Node 20+ e, para o app de computador, Rust e as ferramentas de build do Visual Studio.

```powershell
npm install
npm run dev        # versão web em http://localhost:5173
npm test
npm run app        # janela do app em modo de desenvolvimento
npm run app:build  # gera o instalador em src-tauri/target/release/bundle/nsis
```

## Créditos

O protocolo da impressora foi documentado pela comunidade, em especial
[NaitLee/Cat-Printer](https://github.com/NaitLee/Cat-Printer) e [s8n/cataclysm](https://github.com/s8n/cataclysm).
