// arpaT / arpaP: id sensori ARPA Lombardia (temperatura / precipitazione), verificati sul
// registro stazioni https://www.dati.lombardia.it/d/nf78-nj6b. arpaName: stazione mostrata in app.
// arpaRad: sensore di radiazione solare globale (solo Clusone), usato di giorno per stimare le nubi.
// arpaLat / arpaLon / arpaAlt: posizione della stazione, usata per misurare l'errore del modello
// proprio dove sta il sensore (correzione locale delle previsioni di temperatura).
const ARPA_CLUSONE = {
  arpaT: '14367', arpaP: '14384', arpaRad: '14385', arpaName: 'Clusone SP 671 (564 m)',
  arpaLat: 45.88095, arpaLon: 9.93314, arpaAlt: 564
};
const ARPA_CASTIONE = {
  arpaT: '9003', arpaP: '9092', arpaName: 'Castione della Presolana (1180 m)',
  arpaLat: 45.92846, arpaLon: 10.06333, arpaAlt: 1180
};

// correctTemp: corregge la temperatura prevista con l'errore misurato alla stazione ARPA.
// Solo dove il paese è vicino alla stazione: nelle prove, l'errore di una stazione applicato a
// località a 7-10 km di distanza peggiorava la previsione (es. Casnigo 1,02 -> 1,22 °C).
const LOCATIONS = [
  { id: 'clusone', name: 'Clusone', alt: 648, lat: 45.8861, lon: 9.9482, ...ARPA_CLUSONE, correctTemp: true },
  { id: 'rovetta', name: 'Rovetta', alt: 658, lat: 45.8936, lon: 9.9834 },
  { id: 'san-lorenzo', name: 'San Lorenzo', alt: 680, lat: 45.8781601, lon: 9.9778603 },
  { id: 'fino', name: 'Fino del Monte', alt: 662, lat: 45.8926, lon: 9.9961 },
  { id: 'onore', name: 'Onore', alt: 700, lat: 45.8907, lon: 10.0116 },
  { id: 'songavazzo', name: 'Songavazzo', alt: 640, lat: 45.8809, lon: 10.0028 },
  { id: 'cerete', name: 'Cerete', alt: 612, lat: 45.8686, lon: 9.9958 },
  { id: 'castione', name: 'Castione della Presolana', alt: 870, lat: 45.9154, lon: 10.0626, ...ARPA_CASTIONE, correctTemp: true },
  { id: 'pora', name: 'Monte Pora', alt: 1400, lat: 45.8878, lon: 10.0886 },
  { id: 'piario', name: 'Piario', alt: 690, lat: 45.8928396, lon: 9.9252578 },
  { id: 'villa-d-ogna', name: 'Villa d\'Ogna', alt: 542, lat: 45.9073981, lon: 9.9311262 },
  { id: 'parre', name: 'Parre', alt: 650, lat: 45.8758, lon: 9.8939 },
  { id: 'ardesio', name: 'Ardesio', alt: 608, lat: 45.9378, lon: 9.9306 }
];
