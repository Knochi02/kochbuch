// ---------- Startseite: Suche und Kategorien ----------

const liste = document.querySelector(".rezepte");

if (liste) {
    const karten = [...liste.querySelectorAll(".karte")];
    const knoepfe = [...document.querySelectorAll(".filter button")];
    const suche = document.getElementById("suche");
    const nichts = document.querySelector(".nichts");
    let kategorie = "alle";

    // "Käse", "kaese" und "kase" sollen alle gefunden werden
    const varianten = (text) => {
        const t = text.toLowerCase();
        const umlaute = t.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
        const ohne = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return [t, umlaute, ohne];
    };

    const filtern = () => {
        const begriff = suche.value.trim().toLowerCase();
        let treffer = 0;
        for (const karte of karten) {
            const passt = (kategorie === "alle" || karte.dataset.kategorie === kategorie)
                && varianten(karte.textContent + " " + karte.dataset.kategorie).some((v) => v.includes(begriff));
            karte.hidden = !passt;
            if (passt) treffer++;
        }
        for (const k of knoepfe) k.setAttribute("aria-pressed", k.dataset.kategorie === kategorie);
        liste.classList.toggle("gefiltert", treffer < karten.length);
        nichts.hidden = treffer > 0;
    };

    // Alte Links wie index.html#suppen funktionieren weiterhin
    const ausAdresse = () => {
        const ziel = location.hash.slice(1);
        if (knoepfe.some((k) => k.dataset.kategorie === ziel)) kategorie = ziel;
        filtern();
    };

    for (const k of knoepfe) {
        k.addEventListener("click", () => {
            kategorie = k.dataset.kategorie;
            history.replaceState(null, "", kategorie === "alle" ? location.pathname : "#" + kategorie);
            filtern();
        });
    }
    suche.addEventListener("input", filtern);
    window.addEventListener("hashchange", ausAdresse);
    ausAdresse();
}

// ---------- Rezeptseite: Portionen umrechnen ----------

const portionen = document.getElementById("portionen");

if (portionen) {
    const grundmenge = Number(portionen.defaultValue);
    const min = Number(portionen.min);
    const max = Number(portionen.max);
    const [weniger, mehr] = document.querySelectorAll(".portionen button");

    const mengen = [...document.querySelectorAll("[data-weight], [data-volume], [data-count]")].map((el) => ({
        el,
        original: parseFloat(el.textContent.replace(",", ".")),
        stueck: el.hasAttribute("data-count"),
        wert: 0,
    }));

    // Wörter mit Einzahl/Mehrzahl richten sich nach der Stückzahl, die davor steht
    const woerter = [...document.querySelectorAll("[data-ein]")].map((el) => ({
        el,
        menge: mengen.findLast((m) => m.stueck && m.el.closest("li") === el.closest("li")
            && (m.el.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)),
    }));

    const brueche = [[0.125, "⅛"], [0.25, "¼"], [1 / 3, "⅓"], [0.375, "⅜"], [0.5, "½"], [0.625, "⅝"], [2 / 3, "⅔"], [0.75, "¾"], [0.875, "⅞"]];

    const alsText = (wert, stueck) => {
        if (stueck) {
            const ganz = Math.floor(wert);
            const bruch = brueche.find(([b]) => Math.abs(wert - ganz - b) < 0.01);
            if (bruch) return (ganz || "") + bruch[1];
        }
        const stellen = wert >= 10 ? (stueck ? 1 : 0) : 2;
        return wert.toLocaleString("de-DE", { maximumFractionDigits: stellen, useGrouping: false });
    };

    const umrechnen = () => {
        const anzahl = Math.min(max, Math.max(min, Math.round(Number(portionen.value)) || grundmenge));
        for (const m of mengen) {
            m.wert = (m.original * anzahl) / grundmenge;
            m.el.textContent = alsText(m.wert, m.stueck);
        }
        for (const w of woerter) {
            if (w.menge) w.el.textContent = w.menge.wert <= 1 ? w.el.dataset.ein : w.el.dataset.mehr;
        }
        weniger.disabled = anzahl <= min;
        mehr.disabled = anzahl >= max;
        return anzahl;
    };

    const aendern = (um) => {
        portionen.value = umrechnen() + um;
        portionen.value = umrechnen();
    };

    weniger.addEventListener("click", () => aendern(-1));
    mehr.addEventListener("click", () => aendern(1));
    portionen.addEventListener("input", () => { if (portionen.value) umrechnen(); });
    portionen.addEventListener("change", () => { portionen.value = umrechnen(); });
    portionen.form.addEventListener("submit", (e) => e.preventDefault());
    portionen.value = umrechnen();

    // ---------- Zutaten und Schritte abhaken ----------

    for (const li of document.querySelectorAll(".zutaten li")) {
        const haken = document.createElement("input");
        haken.type = "checkbox";
        haken.autocomplete = "off";
        haken.setAttribute("aria-label", li.lastElementChild.textContent + " abhaken");
        li.append(haken);
    }

    document.querySelectorAll(".schritte li").forEach((li, i) => {
        const knopf = document.createElement("button");
        knopf.type = "button";
        knopf.textContent = i + 1;
        knopf.title = "Schritt abhaken";
        knopf.setAttribute("aria-label", `Schritt ${i + 1} erledigt`);
        knopf.setAttribute("aria-pressed", "false");
        knopf.addEventListener("click", () => {
            const fertig = li.classList.toggle("fertig");
            knopf.textContent = fertig ? "✓" : i + 1;
            knopf.setAttribute("aria-pressed", fertig);
        });
        li.prepend(knopf);
    });

    // Lange Zutatenlisten: beim Mitscrollen am unteren Rand festhalten statt am oberen
    const spalte = document.querySelector(".zutaten-spalte");
    const festhalten = () => {
        spalte.style.setProperty("--oben", Math.min(24, window.innerHeight - spalte.offsetHeight - 24) + "px");
    };
    new ResizeObserver(festhalten).observe(spalte);
    window.addEventListener("resize", festhalten);

    // ---------- Kochmodus: Bildschirm bleibt an, Schrift wird größer ----------

    const schalter = document.querySelector(".kochmodus");
    const hinweis = document.querySelector(".kochmodus-hinweis");
    let kocht = false;
    let sperre = null;

    const wachHalten = async () => {
        try {
            const neu = await navigator.wakeLock.request("screen");
            if (!kocht) return neu.release(); // inzwischen wieder ausgeschaltet
            sperre = neu;
            hinweis.textContent = "Der Bildschirm bleibt jetzt an.";
        } catch {
            if (kocht) hinweis.textContent = "Größere Schrift ist an. Den Bildschirm kann dieser Browser gerade nicht wach halten.";
        }
    };

    schalter.addEventListener("click", () => {
        kocht = !kocht;
        schalter.setAttribute("aria-checked", kocht);
        document.body.classList.toggle("kocht", kocht);
        hinweis.hidden = !kocht;
        if (kocht) {
            hinweis.textContent = "";
            wachHalten();
        } else {
            sperre?.release();
            sperre = null;
        }
    });

    // Der Browser löst die Sperre beim Wechsel der App, danach neu anfordern
    document.addEventListener("visibilitychange", () => {
        if (kocht && document.visibilityState === "visible") wachHalten();
    });
}
