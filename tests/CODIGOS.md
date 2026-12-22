# Códigos de exemplo da rodada 5

Gerados por `gerar.mjs` (determinístico). Reproduza com `node cli.mjs`; este arquivo com `node gerar-md.mjs`. Os exemplos da raiz não foram alterados.

### 1: Vale do rio
Oval pequena com um rio no meio, ponte dupla e a mesa decorada. Nada fica sobre a água.

- Mapa: Original · peças: 53 · composição do jogador: carga, tanque, passageiros · rio: reta 0, tick 60
- Código (236 caracteres), para colar em "Receber maquete" ou em `#m=`:

```
CAEDGAIBJAADBC8bAxsDAy8DfJkz8zkMye2Zh4xhUfDhJWxQQsnqRUHqdtECeujBjJjKZDkJSy3KQ3xIXWwpfiGBV5GJpsSKmTRhmy0Z6AXMm-xprGECw6mhl_DI1HnEhyjLjqUEP8DBlZgEefnqcnnKgjWjbbhLlBwJW71B9PlAN9yCJ-TDY2CSc2AgNixMiRzKhKjMnAkasGHAWjlaSi3pWfXCLEwkknhD3bmonPTq
```

- Código com a ponte gravada (v9, 243 caracteres; `separar()` de `rio.mjs` devolve o código acima e a ponte):

```
CQA8AAAIAQMYAgEkAAMELxsDGwMDLwN8mTPzOQzJ7ZmHjGFR8OElbFBCyepFQep20QJ66MGMmMpkOQlLLcpDfEhdbCl-IYFXkYmmxIqZNGGbLRnoBcyb7GmsYQLDqaGX8MjUecSHKMuOpQQ_wMGVmAR5-epyecqCNaNtuEuUHAlbvUH0-UA33IIn5MNjYJJzYCA2LEyJHMqEqMycCRqwYcBaOVpKLelZ9cIsTCSSeEPduaic9Oo
```

### 2: Pátio de dois trens
Oval ampliada com desvio para dois trens de três vagões, armazéns e a estação no centro.

- Mapa: Ampliado · peças: 71 · composição do jogador: carga, tanque, passageiros · desvio: reta 0, vão de 2 a 38 unidades
- Código (411 caracteres), para colar em "Receber maquete" ou em `#m=`:

```
CAEDGAIBJAAGBAECCACYAEcpBSkFBUcFhkHGANYYKAKl-GcAGLhqAZa4iAGfwmAD53ACAgG6iANtyUIDxglKAlvASQJXqi0BWbqKAn2QZwJb2AoB8oGHAaQqpwMJ0UsBy5lDAI8KTAP7aSICJrBJA2jorQOLOiQBj9iGAGIpKwONeUoA2MIBA0lBRAJhUkUD6bCEAYPCRwLNOCECeAADAJyiZQD0oKMD-xhOAK0ggwFjKkgD-ZksACboigO6EUsC-aANAPW4RAGMESMD3WErABiCSgAcSkgD78qmACRABgM80koCtMArAeNQJwG_siQApdqqAuW4JwOggUkBw9FnAD1CKgJt6gMDu5lkAmZQQQCB6q0DbHhlAI9oiwEp0gkDheIjACiJqAIl8EECu0IpA6eJKgM
```

Trens do despacho no pátio: A = carga, tanque, passageiros; B = tanque, passageiros, carga (`criarVias(track, A, B)`: margem de parada 17,8 m, 20 voltas testadas).

### 3 (extra, os dois recursos juntos): Vale com pátio
O pátio de dois trens com um rio atravessando as duas laterais curtas.

- Mapa: Ampliado · peças: 61 · composição do jogador: carga, tanque, passageiros · rio: reta 1, tick 36 · desvio: reta 0, vão de 2 a 38 unidades
- Código (358 caracteres), para colar em "Receber maquete" ou em `#m=`:

```
CAEDGAIBJAAGBAECCACYAEcpBSkFBUcFfLHEADL6AwOXigEA8akiAzOxLAAb-aoCt4BEAxypAAJ8wQIB5IkLA6o6YQIHOa4B6HIDAPi4CQG-WEMB3TgjA9vQgwBR0GADMnKiAZbpgAAa2KwDelkLAbRKZAKMiCQBIfpiAgcRIwF_qiIAcihjAi8oIgDTACMDhxAkA4XCRAMCqaIATUFLAkEwTQJoGqECe3KrAMuarQHMeAoCmAkKAvxJJQLNqSoAn_FCAl8BDABDIqwBrQgKA0TBKgAvQkoA4ShLAIlYpAJNooIB6kKsArJJIwDpySkAKAFMAFHobQGU0YoCFtBDAR75CQOHQgoDaKhEAA
```

- Código com a ponte gravada (v9, 364 caracteres; `separar()` de `rio.mjs` devolve o código acima e a ponte):

```
CQEkAAAIAQMYAgEkAAYEAQIIAJgARykFKQUFRwV8scQAMvoDA5eKAQDxqSIDM7EsABv5qgK3gEQDHKkAAnzBAgHkiQsDqjphAgc5rgHocgMA-LgJAb5YQwHdOCMD29CDAFHQYAMycqIBlumAABrYrAN6WQsBtEpkAoyIJAEh-mICBxEjAX-qIgByKGMCLygiANMAIwOHECQDhcJEAwKpogBNQUsCQTBNAmgaoQJ7cqsAy5qtAcx4CgKYCQoC_EklAs2pKgCf8UICXwEMAEMirAGtCAoDRMEqAC9CSgDhKEsAiVikAk2iggHqQqwCskkjAOnJKQAoAUwAUehtAZTRigIW0EMBHvkJA4dCCgNoqEQA
```

## Rio + desvio: onde dá e onde não dá

| Mapa | Rio nas retas | Vão do desvio (u) | Resultado | Posições de ponte | Motivo |
|---|---|---|---|---|---|
| Original | longas (0 e 2) | 22.5 | inviável | 0 | nenhuma posição de ponte aceita (desvio) + dois trens de 3 vagões não cabem: Trem A (principal): o trecho próprio mede 67,5 m, mas o trem pede 101,8 m (66,2 m de trem e duas folgas de 17,8 m nas junções). |
| Original | curtas (1 e 3) | 22.5 | inviável | 0 | nenhuma posição de ponte aceita (reta-curta) + dois trens de 3 vagões não cabem: Trem A (principal): o trecho próprio mede 67,5 m, mas o trem pede 101,8 m (66,2 m de trem e duas folgas de 17,8 m nas junções). |
| Ampliado | longas (0 e 2) | 36 | inviável | 0 | nenhuma posição de ponte aceita (desvio) |
| Ampliado | curtas (1 e 3) | 36 | viável | 50 | — |
| Grande | longas (0 e 2) | 36 | viável | 158 | — |
| Grande | curtas (1 e 3) | 36 | viável | 146 | — |

Resumo: o desvio para dois trens de 3 vagões pede um vão de ≈ 34 unidades (101,8 m = 66,2 m de trem + duas margens de 17,8 m). No mapa Original ele nem cabe. No Ampliado a reta longa tem 48: o rio só cabe nas retas curtas, porque nas longas a faixa de 12 unidades (mais 0,3 de folga) cruzaria o desvio. No Grande cabe em qualquer combinação.
