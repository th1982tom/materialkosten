# Materialkosten v0.7.20 installieren

Repository: https://github.com/th1982tom/materialkosten

Nach Veröffentlichung in HACS/Marketplace aktualisieren und Home Assistant neu starten.
Bei manueller Installation den Ordner `custom_components/materialkosten` aus der ZIP
in die Home-Assistant-Konfiguration übernehmen und danach neu starten.
Die Integration nicht löschen oder neu anlegen. Der Speicherschlüssel
`.storage/materialkosten.data` und Speicherversion 2 bleiben unverändert.

Home Assistant installiert die PDF-Abhängigkeit `reportlab==4.4.9` aus dem Paketregister.
Für die erste Installation dieser Abhängigkeit benötigt Home Assistant Internetzugriff.
Es sind keine zusätzliche Lovelace-Ressource und kein externer PDF-Dienst notwendig.

## Zahlungsangaben und PDF

Auftrag öffnen → Auftrag bearbeiten → Bezahlt am / Zahlungsart eintragen.
Bei abgeschlossenen Aufträgen zuerst den Status wieder ändern.
Ein leer gelassenes Zahlungsdatum oder eine leere Zahlungsart bedeutet „Nicht angegeben“.
Die Angaben beziehen sich auf den vorhandenen Gesamtbetrag „Bereits bezahlt“.

Auftrag öffnen → Materialliste als PDF → PDF im Download-Ordner ablegen und in Paperless importieren.
Der Export steht auch bei abgeschlossenen Aufträgen zur Verfügung und verändert nichts am Auftrag.
Er enthält die Materialpositionen; Arbeitskosten werden nur als separate Summe ausgewiesen.
Die PDF wird bei jedem Download aus dem aktuellen Stand erzeugt. Eine direkte Übertragung
zu Paperless ist nicht erforderlich und nicht Bestandteil dieses Exports.
