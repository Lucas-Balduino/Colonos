# Teste no celular

Leva uns 15 minutos. O computador e o celular precisam estar no mesmo Wi-Fi (ou o computador no cabo do mesmo roteador).

## Abrir o jogo

1. No computador, na pasta do projeto, rode `npm run build` e depois `npm start`. É a versão mais leve, a melhor para julgar velocidade.
2. Descubra o endereço do computador: rode `ipconfig` e procure "Endereço IPv4" na conexão do seu roteador (Ethernet ou Wi-Fi). Costuma começar com `192.168.0` ou `192.168.1`. Ignore VPNs e adaptadores virtuais.
3. No celular, abra `http://ENDERECO:43123`, por exemplo `http://192.168.0.36:43123`. Digite o `http://`, senão alguns navegadores tentam `https`.
4. Se não abrir, veja se o Windows perguntou sobre o firewall e permita o Node.js. Redes de visitantes costumam bloquear um aparelho de falar com o outro.

## O que testar

### Entrada
- [ ] No saguão, toque em "Sentar à mesa" logo de cara. Conte os segundos até a ilha aparecer.
- [ ] Saia, espere uns 5 segundos no saguão e entre de novo com "Mapa aleatório". Deve abrir quase na hora.
- [ ] Durante a espera aparece "Preparando a mesa" com a barra andando.

### Mapa
- [ ] Arraste o mapa com um dedo. Ele acompanha sem engasgar?
- [ ] Aproxime e afaste com dois dedos. A página não deve dar zoom junto.
- [ ] Toque nos botões de mais, menos, centralizar e som. Cada um responde no primeiro toque?
- [ ] A faixa de cima mostra de quem é a vez, os dados e os pontos de todos, sem cortar nada.

### Partida
- [ ] Funde as aldeias e estradas iniciais. Dá para acertar os anéis e tracejados com o dedo?
- [ ] Abra "Construir" e faça uma estrada ou aldeia.
- [ ] Abra "Mesa", role até o fim e feche.
- [ ] Faça uma troca com o banco e uma proposta para os bots.
- [ ] Quando sair 7, mova o ladrão.
- [ ] Bloqueie a tela por um minuto e volte. A partida continua de onde estava?

### Som
- [ ] O som do mar começa só depois do primeiro toque (confira o volume e o modo silencioso).
- [ ] O botão de som cala tudo, e continua mudo depois de recarregar a página.

### Sala com dois aparelhos
- [ ] Crie a sala no celular em "Sala na web". Se criar no computador, abra o jogo pelo mesmo endereço `192.168...`, e não por `localhost`, senão o link do convite não funciona no celular.
- [ ] Copie o link do convite. No Wi-Fi de casa pode aparecer uma caixa com o link para copiar à mão, é esperado.
- [ ] Entre com o segundo aparelho e jogue algumas rodadas. As jogadas aparecem nos dois?
- [ ] Recarregue a página em um deles. Ele deve voltar ao mesmo lugar.

## O que me contar

- Modelo do celular e navegador.
- Segundos até a ilha aparecer, tocando logo de cara e depois de esperar no saguão.
- Se arrastar e dar zoom foi liso, engasgou às vezes ou engasgou sempre, e se o celular esquentou.
- Qualquer botão difícil de acertar ou texto difícil de ler, de preferência com captura de tela.
- Para cada problema: o que você tocou, o que esperava e o que aconteceu.
