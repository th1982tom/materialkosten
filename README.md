# Materialkosten für Home Assistant

Projekt- und Auftragsverwaltung für Materialkosten und Arbeitszeit.

## Installation über HACS

Repository:

`https://github.com/th1982tom/materialkosten`

In HACS → Integrationen → ⋮ → Benutzerdefinierte Repositories → Repository eintragen → Typ **Integration**.

Danach installieren und Home Assistant neu starten.

## Danach

**Einstellungen → Geräte & Dienste → Integration hinzufügen → Materialkosten**

Die Oberfläche wird von der Integration selbst bereitgestellt. Es ist **keine Lovelace-Ressource und kein `/hacsfiles`-Pfad notwendig**.

Nach der Installation erscheint die Seite **Materialkosten** in der Home-Assistant-Seitenleiste.

## Funktionen

- Auftragsnummer
- Projekt/Kunde
- Status Offen / In Bearbeitung / Abgeschlossen
- Material-Stammliste
- Materialpositionen
- Menge × Einzelpreis
- Arbeitszeit
- Stunden × Stundensatz
- Materialkosten
- Arbeitskosten
- Projektgesamtbetrag
- Gesamtsumme

## v0.7.3

- Fix: Dialoge bleiben beim Öffnen sichtbar und werden nicht durch Home-Assistant-State-Updates sofort geschlossen.

## v0.7.4

- Fix: Auftrags-, Material- und Arbeitszeitdialoge bleiben bei Home-Assistant-State-Updates geöffnet.
- Frontend-Modul erhält eine neue Versionskennung zur Vermeidung von Browser-Caching.

## v0.7.5

- Gebuchtes Material wird direkt unter jedem Auftrag angezeigt.
- Anzeige von Menge, Einheit, Einzelpreis und Positionssumme.
- Oberfläche aktualisiert sich nach Änderungen sofort.

## v0.7.6

- Fix: Frontend cache-buster updated so the booked-material view is loaded by Home Assistant.

## v0.7.7

- Neue Auftragsübersicht mit Detailansicht je Auftrag.
- Material und Arbeitszeit werden erst beim Öffnen eines Auftrags angezeigt.
- Materialstamm bleibt über die Auftragsdetailansicht erreichbar.

## v0.7.8

- Einzelne Materialpositionen können direkt im Auftrag gelöscht werden.
- Auch einzelne Arbeitszeitpositionen können direkt im Auftrag gelöscht werden.

## v0.7.9

- Eigener Elementname aus Version und Frontend-Prüfsumme: eine bereits geladene alte Oberfläche kann die aktuelle Ansicht nicht mehr übernehmen.
- Registrierung mit customElements.get abgesichert; erneutes Laden desselben Builds ist sicher.
- Modul-URL mit Version, Prüfsumme und Elementname; statischer Pfad ohne Cache-Header.
- Frontend/HTTP als Abhängigkeiten; Registrierungsfehler werden nicht mehr still verschluckt.
- Auftragsübersicht, Detailansicht und einzelne Löschaktionen bleiben erhalten.
- Auftragsnummer wird auch aus dem bisherigen Sensorfeld angezeigt; nach Dialogschluss wird der aktuelle Zustand gerendert.
- Speicherformat, Speicherschlüssel, Sensor-IDs und Service-Namen unverändert.

## v0.7.10

- Material direkt zum Auftrag hinzufügen, ohne vorherigen Materialstammeintrag.
- Auswahl zwischen vorhandenen Stammdaten und freier Eingabe von Name, Einheit und Preis.
- Optionales Kontrollkästchen „Auch in den Materialstamm übernehmen“, standardmäßig aus.
- Gleicher Name und gleiche Einheit erzeugen keinen doppelten Stammeintrag; bestehender Standardpreis bleibt erhalten.
- Position und optionaler Stammeintrag werden zusammen gespeichert.
- Speicherformat und bestehende Daten bleiben unverändert.

## v0.7.11

- Status-Auswahl wird nicht mehr durch Updates anderer Home-Assistant-Sensoren geschlossen.
- Änderungen an Materialkosten-Daten werden bei fokussierter Status-Auswahl bis zum Verlassen des Feldes zurückgestellt.
- Bei einem fehlgeschlagenen Statuswechsel erscheint eine Fehlermeldung.
- Freie Materialeingabe, optionale Stammdatenübernahme und bestehende Daten bleiben erhalten.

## v0.7.12

- Material kann ohne Einzelpreis zum Auftrag gebucht werden. Ein leeres Preisfeld zählt als 0 Euro.
- Gilt für freie Eingabe und vorhandene Stammdaten; optionale Stammdatenübernahme bleibt möglich.
- Der Service add_item akzeptiert fehlende, leere oder null-Preise als 0 Euro. Negative und ungültige Preise bleiben unzulässig.
- Bestehende Daten und Speicherformat unverändert.

## v0.7.13

- Auftragsnummer, Auftragsname, Kunde und Notiz nachträglich über Auftrag bearbeiten ändern.
- Zusätzlicher mehrzeiliger Text im Notizfeld möglich.
- Neuer Service update_project ändert nur angegebene Textfelder.
- Auftrags-ID, Status, Zeitstempel, Materialien und Arbeitszeiten bleiben erhalten.

## v0.7.14

- Jede gebuchte Material- und Arbeitszeitposition hat einen Bearbeiten-Button.
- Vorausgefüllte Dialoge für Materialname, Menge, Einheit, Einzelpreis und Notiz bzw. Datum, Tätigkeit, Stunden und Stundensatz.
- Speichern aktualisiert die bestehende Position und berechnet die Summen neu. Abbrechen speichert nichts.
- IDs, Auftragszuordnung und Buchungsdatum des Materials bleiben erhalten; Materialstammdaten werden beim Bearbeiten einer Position nicht verändert.
- Materialpreis darf leer bleiben (0 Euro). Ungültige Werte werden ohne Änderung der Position abgelehnt.
- Speicherformat und bestehende Aufträge bleiben erhalten.

## v0.7.15

Unter **Auftrag bearbeiten → Bereits bezahlt (€)** den bisher insgesamt erhaltenen Betrag eintragen. Die Übersicht und die Auftragsdetails zeigen Guthaben, offenen Betrag oder einen ausgeglichenen Auftrag. Beispiel: 100 € erhalten bei 50 € Gesamtkosten ergibt 50 € Guthaben. Bestehende Aufträge ohne Zahlbetrag starten bei 0 €.

## v0.7.16

Offene und laufende Aufträge stehen vor abgeschlossenen Aufträgen. Innerhalb beider Gruppen erscheinen die neuesten Aufträge zuerst.

## v0.7.17

- Material und Arbeitszeit zeigen den Buchungszeitpunkt. Neue Positionen speichern Datum und Uhrzeit unveränderlich in UTC; die Anzeige nutzt die in Home Assistant eingestellte Zeitzone.
- Bei älteren Materialpositionen erscheint das bereits gespeicherte Buchungsdatum ohne erfundene Uhrzeit.
- Bei älteren Arbeitszeitpositionen ist der Buchungszeitpunkt nicht gespeichert; das Arbeitsdatum bleibt separat sichtbar.
- Nachträgliches Bearbeiten verändert den Buchungszeitpunkt nicht. Keine Datenmigration oder Änderungen bestehender Positionen.


## v0.7.18
Abgeschlossene Aufträge sind gegen Bearbeiten, Buchen und Löschen gesperrt, auch über Services. Statusänderungen bleiben möglich. Arbeitszeiten über Von/Bis eingeben; Bis vor Von gilt als Folgetag. Alte Stundenwerte bleiben erhalten, bei Bearbeitung werden Uhrzeiten ergänzt. Neue Aufträge erhalten automatisch die nächste Jahresnummer; gespeicherter Zähler verhindert Wiedervergabe gelöschter Nummern. Vorhandene Daten bleiben erhalten.


## v0.7.19
Material erfassen startet immer mit Freie Eingabe / neues Material und Einzelpreis 0,00 €. Vorhandene Stammdaten bleiben auswählbar. Beim Wechsel zurück zur freien Eingabe wird der Preis auf 0,00 € zurückgesetzt.

## v0.7.20

- Unter **Auftrag bearbeiten**: **Bezahlt am** und **Zahlungsart** (z. B. Bar, Überweisung, PayPal). Die optionalen Angaben beziehen sich auf den bereits bezahlten Gesamtbetrag. Bestehende Beträge bleiben erhalten; fehlende Zahlungsangaben werden nicht erfunden.
- In den Auftragsdetails: **Materialliste als PDF** erstellt einen direkten Download mit Auftragsnummer, Kunde, Materialpositionen, Buchungsdaten, Mengen, Preisen, Materialsumme und Zahlungsangaben. Arbeitskosten und Auftragssumme werden separat ausgewiesen.
- Die PDF enthält durchsuchbaren Text und eingebettete Schrift, wiederholte Tabellenüberschriften, Seitenzahlen und Dokumentmetadaten für die Ablage in Paperless. Lange Listen werden automatisch umgebrochen. Auch abgeschlossene Aufträge können exportiert werden.
- Der Export erfordert eine Home-Assistant-Anmeldung, erstellt keine öffentlich erreichbaren Dateien und verändert keine Daten. ReportLab 4.4.9 wird als Abhängigkeit von Home Assistant installiert.
- Auftragssperre, automatische Nummern, Von/Bis-Zeiten und freie Materialeingabe mit 0,00 € bleiben erhalten.
