// Kochbuch als App: Offline-Speicher und die Meldung zum Installieren
{
    const basis = new URL(".", document.currentScript.src);

    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
        navigator.serviceWorker.register(new URL("sw.js", basis)).catch((err) => console.error("Offline-Speicher:", err));
    }

    const PAUSE_TAGE = 30; // so lange bleibt die Meldung nach dem Schließen weg
    const lesen = () => { try { return Number(localStorage.getItem("app-meldung")) || 0; } catch { return 0; } };
    const merken = () => { try { localStorage.setItem("app-meldung", Date.now()); } catch { /* privater Modus */ } };

    const istApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    // iPads geben sich als Mac aus, haben aber einen Touchscreen
    const istIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const istAndroid = /Android/.test(navigator.userAgent);
    const pausiert = Date.now() - lesen() < PAUSE_TAGE * 864e5;

    let meldung = null;
    const schliessen = () => { meldung?.remove(); meldung = null; };

    const zeigen = (text, installieren) => {
        if (meldung) return;
        meldung = document.createElement("aside");
        meldung.className = "app-meldung";
        meldung.setAttribute("aria-label", "App installieren");
        meldung.innerHTML = `
            <img src="${new URL("icons/icon-192.png", basis)}" alt="" width="52" height="52">
            <div><strong>Kochbuch als App</strong><p>${text}</p></div>
            ${installieren ? '<button type="button" class="ja">Installieren</button>' : ""}
            <button type="button" class="zu" aria-label="Meldung schließen">×</button>`;
        meldung.querySelector(".zu").addEventListener("click", () => { merken(); schliessen(); });
        meldung.querySelector(".ja")?.addEventListener("click", installieren);
        document.body.append(meldung);
    };

    if (!istApp && !pausiert) {
        if (istIOS) {
            // Apple bietet keinen Installieren-Knopf an, deshalb eine Anleitung
            const teilen = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            zeigen(`Tippe auf <b>Teilen</b> ${teilen} (eventuell erst auf <b>•••</b>), dann auf <b>Zum Home-Bildschirm</b>.`);
        } else if (istAndroid) {
            // Kommt nur, wenn die App noch nicht installiert ist
            window.addEventListener("beforeinstallprompt", (e) => {
                e.preventDefault();
                zeigen("Läuft auch offline.", async () => {
                    schliessen();
                    e.prompt();
                    const { outcome } = await e.userChoice;
                    if (outcome === "dismissed") merken();
                });
            });
            window.addEventListener("appinstalled", schliessen);
        }
    }
}
