# Meteo Clusone & Alta Val Seriana

Web app meteo leggera, open source e installabile come **PWA** (Progressive Web App), dedicata a **Clusone (BG)** e ai comuni circostanti dell'Alta Val Seriana.

> **Stato del progetto:** App in costruzione.

## Funzionalità principali
- **10 località preconfigurate:** Clusone, Rovetta, Castione della Presolana, Fino del Monte, Onore, Songavazzo, Cerete, Parre, Ardesio e Monte Pora (con salvataggio dell'ultima scelta).
- **Dati meteo in tempo reale** tramite [Open-Meteo API](https://open-meteo.com/): condizioni attuali, previsioni orarie (24 ore) e settimanali (7 giorni).
- **Radar precipitazioni live** basato su [Leaflet](https://leafletjs.com/) e [RainViewer API](https://www.rainviewer.com/).
- **Tema chiaro/scuro** automatico o manuale.
- **Pronta per GitHub Pages e PWA** (include `manifest.json`, `sw.js` e icona SVG).

## Struttura del repository
```text
├── index.html       # Struttura principale della web app
├── style.css        # Stili personalizzati e fix dark mode
├── locations.js     # Coordinate e altitudini delle località
├── app.js           # Logica API, rendering meteo e radar
├── manifest.json    # Configurazione PWA
├── sw.js            # Service Worker per la cache dei file statici
├── icon.svg         # Icona dell'app
├── LICENSE          # Licenza MIT (codice sorgente)
└── README.md        # Documentazione, fonti e disclaimer
```

## Come pubblicarla su GitHub Pages
1. Crea un repository pubblico su GitHub (es. `meteo-clusone`).
2. Carica tutti i file di questa cartella nel branch `main`.
3. Vai su **Settings → Pages**.
4. Sotto *Build and deployment → Branch*, seleziona `main` e `/ (root)`, poi clicca **Save**.
5. Dopo circa un minuto l'app sarà disponibile su `https://superlex86.github.io/meteo-clusone/`.

## Fonti dati e licenze
Il **codice sorgente** di questo progetto è rilasciato sotto **Licenza MIT** (vedi [LICENSE](LICENSE)). I **dati meteo, radar e cartografici** restano di proprietà dei rispettivi fornitori e soggetti alle loro licenze:

| Fonte | Utilizzo | Licenza / Termini |
| :--- | :--- | :--- |
| **[Open-Meteo](https://open-meteo.com/)** | Modelli previsionali (attuali, 24h, 7gg) | Dati sotto **CC BY 4.0**, piano gratuito per uso **non commerciale** |
| **[RainViewer](https://www.rainviewer.com/)** | Layer radar precipitazioni | API pubblica gratuita con **attribuzione obbligatoria** |
| **[OpenStreetMap](https://www.openstreetmap.org/copyright)** | Mappa base | **ODbL** (Open Database License) |

> *Nota per sviluppi futuri:* si sta valutando l'integrazione dei dati ufficiali a terra di **ARPA Lombardia (Open Data)** sotto licenza **CC BY 4.0** per affiancare alle previsioni le rilevazioni reali delle stazioni in valle.

## Disclaimer
I dati mostrati hanno **solo scopo informativo** e derivano da modelli numerici previsionali (non sostituiscono i bollettini ufficiali della Protezione Civile o degli enti preposti). Il software è fornito *"così com'è"* (*AS IS*), senza alcuna garanzia.

© 2026 Alessio Zanni — [Licenza MIT](LICENSE)
