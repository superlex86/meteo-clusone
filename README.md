# Meteo Clusone & Alta Val Seriana

Web app meteo leggera, open source e installabile come **PWA** (Progressive Web App), dedicata a **Clusone (BG)** e ai comuni circostanti dell'Alta Val Seriana.

> **Stato del progetto:** App in costruzione.

## Funzionalità principali
- **13 località preconfigurate:** Clusone, Rovetta, San Lorenzo di Rovetta, Fino del Monte, Onore, Songavazzo, Cerete, Castione della Presolana, Monte Pora, Piario, Villa d'Ogna, Parre e Ardesio (con salvataggio dell'ultima scelta).
- **Dati meteo in tempo reale** tramite [Open-Meteo API](https://open-meteo.com/) (con quota `elevation`, raffiche, neve e zero termico) e integrazione delle stazioni locali **ARPA Lombardia** (`647i-nhxk`) per temperatura e pioggia reali quando disponibili.
- **Radar precipitazioni live** basato su [Leaflet](https://leafletjs.com/) e [RainViewer API](https://www.rainviewer.com/), espandibile a schermo intero dai controlli della mappa.
- **Tema chiaro/scuro** automatico o manuale.
- **Pronta per GitHub Pages e PWA** (include `manifest.json`, `sw.js` e icona SVG).

## Struttura del repository
```text
├── index.html       # Struttura principale della web app
├── css/
│   └── style.css    # Stili personalizzati e fix dark mode
├── js/
│   ├── locations.js # Coordinate e altitudini delle località
│   ├── app-config.js # Versione dell'app condivisa con PWA e footer
│   ├── app.js       # Logica API, rendering meteo e radar
│   └── sw.js        # Logica del service worker
├── icons/
│   ├── icon.svg
│   ├── apple-touch-icon-180.png
│   ├── icon-192.png
│   └── icon-512.png
├── manifest.json    # Configurazione PWA
├── sw.js            # Loader root: mantiene lo scope PWA e carica js/sw.js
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
| **[MeteoSvizzera](https://www.meteoswiss.admin.ch/)** (via Open-Meteo) | Modello ICON-CH1/CH2 per i primi 5 giorni; temperature corrette dall'app con le stazioni ARPA | **CC BY 4.0**, uso commerciale ammesso; citare "Fonte: MeteoSvizzera" senza far intendere un sostegno di MeteoSvizzera |
| **[RainViewer](https://www.rainviewer.com/)** | Layer radar precipitazioni | API pubblica gratuita con **attribuzione obbligatoria** |
| **[ARPA Lombardia (Open Data)](https://www.dati.lombardia.it/)** | Rilevazioni a terra (`647i-nhxk`, filtri `VA` e `-9999`) | **CC BY 4.0** |
| **[OpenStreetMap](https://www.openstreetmap.org/copyright)** | Mappa base | **ODbL** (Open Database License) |

> *Nota su ARPA Lombardia:* gli orari sono in ora solare (UTC+1 tutto l'anno) e i dati arrivano con circa 2 ore di ritardo; l'app li converte e li usa se hanno meno di 3 ore, scartando stati diversi da `VA` e valori `-9999`. La pioggia mostrata è la somma delle ultime 24 ore (e dell'ultima ora) del pluviometro. Se il pluviometro non ha misurato pioggia nell'ultima ora, l'app non mostra la pioggia prevista dal modello. Senza dati ARPA recenti l'app usa la stima Open-Meteo.

## Disclaimer
I dati mostrati hanno **solo scopo informativo** e derivano da modelli numerici previsionali (non sostituiscono i bollettini ufficiali della Protezione Civile o degli enti preposti). Il software è fornito *"così com'è"* (*AS IS*), senza alcuna garanzia.

© 2026 Alessio Zanni — [Licenza MIT](LICENSE)
