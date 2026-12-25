// Macht das Kochbuch offline nutzbar. Mit Internet wird immer die aktuelle Fassung geladen.
// Neue Rezepte müssen hier NICHT eingetragen werden, sie werden aus der index.html gelesen.

const SPEICHER = "kochbuch";
const GRUNDLAGEN = [
    "index.html", "rezepte.css", "einzelrezepte.css", "rezepte.js", "app.js", "favicon.svg",
    "manifest.webmanifest", "schriften/caprasimo.woff2", "schriften/figtree.woff2",
    "icons/icon-192.png", "bilder/gewuerze.jpg",
];

const frisch = (adresse) => fetch(adresse, { cache: "no-cache" });

// Alle Rezeptseiten und Bilder speichern, die auf der Startseite stehen und noch fehlen
const rezepteSpeichern = async (html) => {
    const speicher = await caches.open(SPEICHER);
    const pfade = [...html.matchAll(/(?:href|src)="((?:einzelrezepte|bilder)\/[^"]+)"/g)].map((t) => t[1]);
    await Promise.allSettled([...new Set(pfade)].map(async (pfad) => {
        if (!(await speicher.match(pfad))) {
            const antwort = await frisch(pfad);
            if (antwort.ok) await speicher.put(pfad, antwort);
        }
    }));
};

self.addEventListener("install", (e) => {
    self.skipWaiting();
    e.waitUntil((async () => {
        const speicher = await caches.open(SPEICHER);
        await speicher.addAll(GRUNDLAGEN.map((p) => new Request(p, { cache: "no-cache" })));
        await rezepteSpeichern(await (await speicher.match("index.html")).text());
    })());
});

self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
    const { request } = e;
    if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;

    // ".../kochbuch/" und ".../kochbuch/index.html" sind dieselbe Seite
    const adresse = new URL(request.url);
    adresse.search = adresse.hash = "";
    if (adresse.href === self.registration.scope) adresse.pathname += "index.html";

    const ausNetz = (async () => {
        const antwort = await frisch(request.url);
        if (antwort.ok) {
            const speicher = await caches.open(SPEICHER);
            await speicher.put(adresse.href, antwort.clone());
            if (adresse.pathname.endsWith("/index.html")) {
                e.waitUntil(antwort.clone().text().then(rezepteSpeichern));
            }
        }
        return antwort;
    })();
    e.waitUntil(ausNetz.catch(() => {}));

    e.respondWith((async () => {
        const gespeichert = await (await caches.open(SPEICHER)).match(adresse.href);
        if (!gespeichert) return ausNetz;
        // Bei schlechtem Empfang höchstens 3 Sekunden warten, dann die gespeicherte Fassung zeigen
        const warten = new Promise((fertig) => setTimeout(fertig, 3000, gespeichert));
        return Promise.race([ausNetz.catch(() => gespeichert), warten]);
    })());
});
