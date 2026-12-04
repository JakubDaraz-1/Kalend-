"use strict";
// Malé funkce jsou sdílené třídami. $ vyhledá prvek podle jeho ID.
const $ = id => document.getElementById(id);
const pad = number => String(number).padStart(2, "0");
const dateKey = date => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
const uid = () => crypto.randomUUID();
// textContent chrání uživatelské texty před interpretací jako HTML.
function element(tag, text = "", className = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
}
function button(text, action, className = "") {
    const node = element("button", text, className);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
}
// Akce představuje jednu konkrétní událost; konec je výlučný.
class CalendarEvent {
    constructor(data) {
        for (const key of ["id", "title", "code", "start", "end", "location", "description", "color"]) this[key] = data[key];
    }
    overlaps(day) {
        const start = new Date(day + "T00:00");
        const end = new Date(start);
        end.setDate(end.getDate() + 1);
        return new Date(this.start) < end && new Date(this.end) > start;
    }
    static validate(data) {
        if (typeof data.id !== "string" || !data.id || data.id.length > 250) throw Error("Neplatné ID akce.");
        for (const key of ["title", "code", "location", "description", "start", "end", "color"]) {
            if (typeof data[key] !== "string") throw Error("Chybí textové pole akce: " + key);
        }
        if (!data.title.trim() || data.title.length > 100) throw Error("Název musí mít 1–100 znaků.");
        if (!/^[\p{L}]{1,3}$/u.test(data.code)) throw Error("Zkratka musí mít 1–3 písmena.");
        if (!/^#[0-9a-f]{6}$/i.test(data.color)) throw Error("Neplatná barva.");
        if (![data.start, data.end].every(value => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) && Number.isFinite(new Date(value).getTime()) && new Date(value).getFullYear() >= 1900 && new Date(value).getFullYear() <= 2100)) throw Error("Neplatný termín (1900–2100).");
        for (const value of [data.start, data.end]) {
            const date = new Date(value);
            if (`${dateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}` !== value) throw Error("Datum nebo místní čas neexistuje.");
        }
        if (new Date(data.end) <= new Date(data.start)) throw Error("Konec musí být po začátku.");
        if (data.location.length > 250 || data.description.length > 5000) throw Error("Místo nebo popis je příliš dlouhý.");
    }
}
// Model drží data, pohled je pouze čte a řídicí třída zajišťuje změny.
class CalendarModel {
    constructor(data) {
        CalendarModel.validate(data);
        this.events = data.events.map(item => new CalendarEvent(item));
        this.people = data.people;
        this.attendance = data.attendance;
    }
    static validate(data) {
        if (!data || data.schema !== 1 || ![data.events, data.people, data.attendance].every(Array.isArray)) throw Error("Neplatný formát zálohy.");
        if (data.events.length > 3000 || data.people.length > 1000 || data.attendance.length > 20000) throw Error("Příliš velká data.");
        const events = new Set();
        for (const item of data.events) {
            CalendarEvent.validate(item);
            if (events.has(item.id)) throw Error("Duplicitní ID akce.");
            events.add(item.id);
        }
        const people = new Set();
        for (const person of data.people) {
            if (typeof person.id !== "string" || !person.id || people.has(person.id) || typeof person.name !== "string" || !person.name.trim() || person.name.length > 100 || typeof person.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email) || person.email.length > 250) throw Error("Neplatná osoba.");
            people.add(person.id);
        }
        const pairs = new Set();
        for (const item of data.attendance) {
            const pair = JSON.stringify([item.eventId, item.personId]);
            if (!events.has(item.eventId) || !people.has(item.personId) || pairs.has(pair)) throw Error("Neplatná nebo duplicitní účast.");
            pairs.add(pair);
        }
    }
    toJSON() {
        return {schema: 1, events: this.events, people: this.people, attendance: this.attendance};
    }
    visible(personId = "") {
        return this.events.filter(event => !personId || this.attendance.some(item => item.eventId === event.id && item.personId === personId)).sort((a,b) => a.start.localeCompare(b.start));
    }
}
function sampleData() {
    const year = new Date().getFullYear();
    const month = new Date().getMonth();
    const term = (day, hour) => `${year}-${pad(month+1)}-${pad(day)}T${hour}:00`;
    return {schema: 1, people: [], attendance: [], events: [
        {id: "demo-work", title: "Společné plánování", code: "PLN", start: term(12,"10"), end: term(12,"12"), location: "Učebna", description: "Domluva programu na další období.", color: "#2563eb"},
        {id: "demo-trip", title: "Víkend v horách", code: "HOR", start: term(20,"08"), end: term(22,"18"), location: "Krkonoše", description: "Ukázka vícedenní akce.", color: "#16806a"}
    ]};
}
class CalendarView {
    constructor(app) {
        this.app = app;
    }
    render() {
        const app = this.app;
        const year = app.anchor.getFullYear();
        const month = app.anchor.getMonth();
        let months = [month];
        $("period").textContent = months.length === 12 ? String(year) : months.map(value => new Date(year,value,1).toLocaleDateString("cs-CZ", {month:"long"})).join(" – ") + " " + year;
        $("calendar").className = "calendar " + app.mode;
        $("calendar").replaceChildren();
        for (const value of months) $("calendar").append(this.month(year, value));
        $("legend").replaceChildren(element("strong", "Vysvětlivka akcí"));
        const visible = app.model.visible(app.personId).filter(event => months.some(value => new Date(event.start) < new Date(year,value+1,1) && new Date(event.end) > new Date(year,value,1)));
        for (const event of visible) {
            const item = button(`${event.code} · ${event.title}`, () => app.openEvent(event.id), "legend-item");
            item.style.borderLeftColor = event.color;
            $("legend").append(item);
        }
        if (!visible.length) $("legend").append(element("span", "V tomto období nejsou žádné akce."));
        this.day();
    }
    month(year, month) {
        const card = element("section", "", "month-card");
        const heading = element("h3");
        heading.append(button(new Date(year,month,1).toLocaleDateString("cs-CZ", {month:"long"}), () => {
            this.app.anchor = new Date(year,month,1);
            this.app.mode = "month";
            if ($("mode")) $("mode").value = "month";
            this.render();
        }));
        card.append(heading);
        const grid = element("div", "", "month-grid");
        for (const name of ["Po","Út","St","Čt","Pá","So","Ne"]) grid.append(element("span", name, "weekday"));
        const offset = (new Date(year,month,1).getDay()+6)%7;
        const count = new Date(year,month+1,0).getDate();
        for (let cell = 0; cell < 42; cell++) {
            const day = cell-offset+1;
            if (day < 1 || day > count) {
                grid.append(element("div", "", "empty"));
                continue;
            }
            const key = dateKey(new Date(year,month,day));
            const box = element("div", "", "day");
            if (key === dateKey(new Date())) box.classList.add("today");
            if (key === this.app.selectedDay) box.classList.add("selected");
            const select = button(String(day), () => {this.app.selectedDay = key; this.render();}, "day-number");
            select.setAttribute("aria-label", "Zobrazit den " + key);
            box.append(select);
            const events = this.app.model.visible(this.app.personId).filter(event => event.overlaps(key));
            const limit = this.app.mode === "month" ? 3 : 2;
            for (const event of events.slice(0, limit)) {
                const label = this.app.mode === "month" ? event.title : event.code;
                const mark = button(label, () => this.app.openEvent(event.id), "event-mark");
                mark.style.backgroundColor = event.color;
                mark.title = event.title;
                mark.setAttribute("aria-label", event.title + " – " + key);
                box.append(mark);
            }
            if (events.length > limit) box.append(button("+" + (events.length-limit), () => {this.app.selectedDay = key; this.render();}, "more"));
            grid.append(box);
        }
        card.append(grid);
        return card;
    }
    day() {
        const app = this.app;
        $("day-title").textContent = new Date(app.selectedDay+"T12:00").toLocaleDateString("cs-CZ", {day:"numeric",month:"long",year:"numeric"});
        $("day-events").replaceChildren();
        const events = app.model.visible(app.personId).filter(event => event.overlaps(app.selectedDay));
        for (const event of events) {
            const item = element("article", "", "agenda-item");
            item.style.borderLeftColor = event.color;
            item.append(button(event.title, () => app.openEvent(event.id)), element("p", app.format(event.start) + " – " + app.format(event.end)), element("p", event.location));
            $("day-events").append(item);
        }
        if (!events.length) $("day-events").append(element("p", "Na tento den není nic naplánováno."));
    }
}
class CalendarApp {
    constructor() {
        this.anchor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        this.mode = "month";
        this.personId = "";
        this.selectedDay = dateKey(new Date());
        this.model = new CalendarModel(sampleData());
        this.view = new CalendarView(this);
        $("previous").onclick = () => this.move(-1);
        $("next").onclick = () => this.move(1);
        $("today").onclick = () => {this.anchor = new Date(new Date().getFullYear(),new Date().getMonth(),1); this.selectedDay = dateKey(new Date()); this.view.render();};
        $("close-event").onclick = () => $("event-dialog").close();
        this.view.render();
    }
    message(text) {
        $("status").textContent = text;
        for (const id of ["event", "people"]) {
            const dialog = $(id+"-dialog");
            const output = $(id+"-message");
            if (dialog && dialog.open && output) output.textContent = text;
        }
    }
    format(value) {
        return new Date(value).toLocaleString("cs-CZ", {day:"numeric",month:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit"});
    }
    move(direction) {
        const steps = {month:1, quarter:3, year:12};
        const next = new Date(this.anchor.getFullYear(), this.anchor.getMonth()+direction*steps[this.mode], 1);
        if (next.getFullYear() < 1900 || next.getFullYear() > 2100) return;
        this.anchor = next;
        this.view.render();
    }
    openEvent(id = "") {
        const event = this.model.events.find(item => item.id === id);
        $("event-message").textContent = "";
        $("event-heading").textContent = event ? event.title : "Nová akce";
        $("event-info").textContent = event ? this.format(event.start) + " – " + this.format(event.end) + " · " + event.location + "\n" + event.description : "Vyplň údaje nové akce.";
        $("event-dialog").showModal();
    }
}

const app = new CalendarApp();
