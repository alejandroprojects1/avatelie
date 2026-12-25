# Avateliê

Aplicativo educativo: mede uma foto no próprio aparelho e cria um avatar 3D cartoon para personalizar.
O site inteiro está nesta pasta. Não precisa de compilação. Para testar: `python3 -m http.server`.

## Privacidade
- A foto fica só na memória e é apagada quando o avatar nasce ou quando a pessoa sai da tela.
- Só as medidas e escolhas do avatar ficam no aparelho (`localStorage`, chave `avatelie.avatar`).
- A regra de segurança no `index.html` bloqueia pedidos a outros sites.
- `ia/visao.js` foi alterado: a versão original manda estatísticas de uso ao Google a cada 60 segundos. **Ao atualizar a biblioteca, refaça esse corte.**

## Arquivos
- `js/analise.js`: IA, medidas do rosto e cores
- `js/ficha.js`: transforma medidas em escolhas do avatar
- `js/avatar.js`: o boneco 3D
- `js/cena.js`: palco, luz e câmera 3D
- `js/app.js`: telas

## Licenças
MediaPipe (Apache-2.0), three.js (MIT), Gabarito (OFL). Os textos estão ao lado de cada arquivo.
