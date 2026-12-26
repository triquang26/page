"use strict";
(() => {
const form = document.getElementById("gate"), word = document.getElementById("word"), enter = document.getElementById("enter"), note = document.getElementById("note");
const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
const load = async file => { const r = await fetch(file); if (!r.ok) throw Error(`${file}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
const open = (key, sealed) => crypto.subtle.decrypt({name: "AES-GCM", iv: sealed.subarray(0, 12)}, key, sealed.subarray(12));
const master = raw => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);

const fromPassword = async text => {
  const {salt, rounds, sealed} = await (await fetch("lock.json", {cache: "no-cache"})).json();
  const plain = new TextEncoder().encode(text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
  const base = await crypto.subtle.importKey("raw", plain, "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({name: "PBKDF2", hash: "SHA-256", salt: bytes(salt), iterations: rounds}, base, {name: "AES-GCM", length: 256}, false, ["decrypt"]);
  return new Uint8Array(await open(key, bytes(sealed)));
};

const show = async raw => {
  const key = await master(raw), book = JSON.parse(new TextDecoder().decode(await open(key, await load("p/index.bin")))), kept = new Map();
  window.asset = path => {
    if (!kept.has(path)) kept.set(path, (async () => {
      const [file, type] = book.files[path];
      return URL.createObjectURL(new Blob([await open(key, await load(`p/${file}`))], {type}));
    })().catch(error => { kept.delete(path); throw error; }));
    return kept.get(path);
  };
  const text = async path => (await fetch(await window.asset(path))).text();
  const [style, first, second] = await Promise.all(["style.css", "site.js", "scenes.js"].map(text));
  const add = (tag, set) => Object.assign(document.createElement(tag), set);
  document.head.querySelector("style").textContent = style; document.title = book.title; document.body.innerHTML = book.body;
  const run = (code, type) => new Promise((done, fail) => document.body.append(add("script", {type, onload: done, onerror: fail, src: URL.createObjectURL(new Blob([code], {type: "text/javascript"}))})));
  await run(first, "text/javascript"); await run(second.replaceAll("./vendor/", new URL("vendor/", document.baseURI).href), "module");
  document.documentElement.classList.remove("sent");
};

const bare = text => text.toLowerCase().replace(/[^\p{L}\p{N}-]/gu, "");
const enterWith = async text => {
  note.textContent = ""; enter.disabled = true; enter.textContent = "Opening"; window.onhashchange = null;
  try {
    const raw = await fromPassword(text); history.replaceState(null, "", `#${encodeURIComponent(bare(text))}`); await show(raw);
  } catch (error) {
    document.documentElement.classList.remove("sent"); note.textContent = error.name === "OperationError" ? "Wrong password." : "The page could not be loaded. Try again.";
    enter.disabled = false; enter.textContent = "Open"; word.select(); window.onhashchange = () => location.reload();
  }
};
form.onsubmit = e => { e.preventDefault(); enterWith(word.value); };
const sent = decodeURIComponent(location.hash.slice(1)); window.onhashchange = () => location.reload();
if (!window.crypto?.subtle) { note.textContent = "Open this page over https."; enter.disabled = true; }
else if (sent && !navigator.webdriver) { document.documentElement.classList.add("sent"); enterWith(sent); }
})();
