const {
  useState,
  useEffect,
  useRef
} = React;
const _store = {
  get: async k => {
    const v = localStorage.getItem(k);
    return v === null ? null : {
      key: k,
      value: v
    };
  },
  set: async (k, v) => {
    localStorage.setItem(k, v);
    return {
      key: k,
      value: v
    };
  }
};
window.storage = window.storage || _store;

// ---------- Helpers ----------
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const todayISO = () => new Date().toISOString();
const normalize = s => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const sName = s => `${s.prenom || ""} ${s.nom || ""}`.trim();
const sNameRev = s => `${s.nom || ""} ${s.prenom || ""}`.trim();
const lastName = s => s.nom || s.prenom || "";
const sortStudents = arr => [...arr].sort((a, b) => lastName(a).localeCompare(lastName(b), "fr", {
  sensitivity: "base"
}) || (a.prenom || "").localeCompare(b.prenom || "", "fr", {
  sensitivity: "base"
}));
const STORAGE_KEY = "listes-eleves-v1";

// Lit un élève depuis les formats des autres applications : {prenom,nom,sexe}, {name} ou chaîne
function parseIncomingStudent(s) {
  let prenom = "",
    nom = "",
    sexe = "";
  if (typeof s === "string") {
    const p = s.trim().split(/\s+/);
    prenom = p[0] || "";
    nom = p.slice(1).join(" ");
  } else if (s && (s.prenom !== undefined || s.nom !== undefined)) {
    prenom = (s.prenom || "").trim();
    nom = (s.nom || "").trim();
    sexe = s.sexe || "";
  } else if (s && s.name) {
    const p = s.name.trim().split(/\s+/);
    prenom = p[0] || "";
    nom = p.slice(1).join(" ");
  }
  return {
    prenom,
    nom,
    sexe,
    id: s && s.id
  };
}

// Texte collé : "Nom;Prénom;M" (séparateurs ; , tabulation) ou "Prénom Nom" (une ligne par élève)
function parsePastedList(text) {
  const out = [];
  text.split(/\r?\n/).forEach(line => {
    const l = line.trim();
    if (!l) return;
    if (/[;\t,]/.test(l)) {
      const p = l.split(/[;\t,]/).map(x => x.trim());
      const sx = (p[2] || "").toUpperCase().startsWith("F") ? "F" : (p[2] || "").toUpperCase().startsWith("M") ? "M" : "";
      if (p[0] || p[1]) out.push({
        nom: p[0] || "",
        prenom: p[1] || "",
        sexe: sx
      });
    } else {
      const p = l.split(/\s+/);
      out.push({
        prenom: p[0],
        nom: p.slice(1).join(" "),
        sexe: ""
      });
    }
  });
  return out;
}
function emptyData() {
  return {
    classes: []
  };
}

// ---------- Modale de confirmation ----------
function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger,
  onConfirm,
  onCancel,
  children
}) {
  if (!open) return null;
  return /*#__PURE__*/React.createElement("div", {
    className: "modal-backdrop",
    onClick: onCancel
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("h3", null, title), message && /*#__PURE__*/React.createElement("p", null, message), children, /*#__PURE__*/React.createElement("div", {
    className: "modal-actions"
  }, /*#__PURE__*/React.createElement("button", {
    className: "btn",
    onClick: onCancel
  }, cancelLabel || "Annuler"), /*#__PURE__*/React.createElement("button", {
    className: "btn " + (danger ? "btn-danger" : "btn-primary"),
    onClick: onConfirm
  }, confirmLabel || "OK"))));
}

// ---------- App ----------
function App() {
  const [data, setData] = useState(emptyData());
  const [loaded, setLoaded] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [toast, setToast] = useState(null);
  const [newClass, setNewClass] = useState("");
  const [editingStudent, setEditingStudent] = useState(null);
  const [editDraft, setEditDraft] = useState({
    prenom: "",
    nom: "",
    sexe: ""
  });
  const [addDraft, setAddDraft] = useState({}); // classId -> {prenom, nom, sexe}
  const [renameFor, setRenameFor] = useState(null);
  const [renameVal, setRenameVal] = useState("");
  const [dupFor, setDupFor] = useState(null);
  const [dupName, setDupName] = useState("");
  const [pasteFor, setPasteFor] = useState(null);
  const [pasteText, setPasteText] = useState("");
  const [pasteMode, setPasteMode] = useState("replace");
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [pendingImport, setPendingImport] = useState(null);
  const [importError, setImportError] = useState(null);
  const [pendingBackup, setPendingBackup] = useState(null);
  const fileRef = useRef(null);
  const backupRef = useRef(null);
  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(STORAGE_KEY, false);
        if (res && res.value) {
          const p = JSON.parse(res.value);
          if (p && Array.isArray(p.classes)) setData(p);
        }
      } catch (e) {}
      setLoaded(true);
    })();
  }, []);
  useEffect(() => {
    if (!loaded) return;
    window.storage.set(STORAGE_KEY, JSON.stringify(data), false).catch(() => {});
  }, [data, loaded]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const toggle = id => setExpanded(e => ({
    ...e,
    [id]: !e[id]
  }));
  const nameTaken = (name, exceptId) => data.classes.some(c => c.id !== exceptId && normalize(c.name) === normalize(name));
  const totalStudents = data.classes.reduce((n, c) => n + c.students.length, 0);

  // ---- classes ----
  function addClass() {
    const name = newClass.trim();
    if (!name) return;
    if (nameTaken(name)) {
      setToast("Une classe porte déjà ce nom");
      return;
    }
    const id = uid();
    setData(d => ({
      ...d,
      classes: [...d.classes, {
        id,
        name,
        students: []
      }]
    }));
    setExpanded(e => ({
      ...e,
      [id]: true
    }));
    setNewClass("");
  }
  function renameClass(id) {
    const name = renameVal.trim();
    if (!name) return;
    if (nameTaken(name, id)) {
      setToast("Une classe porte déjà ce nom");
      return;
    }
    setData(d => ({
      ...d,
      classes: d.classes.map(c => c.id === id ? {
        ...c,
        name
      } : c)
    }));
    setRenameFor(null);
  }
  function duplicateClass(id) {
    const name = dupName.trim();
    if (!name) return;
    if (nameTaken(name)) {
      setToast("Une classe porte déjà ce nom");
      return;
    }
    const newId = uid();
    setData(d => {
      const src = d.classes.find(c => c.id === id);
      if (!src) return d;
      return {
        ...d,
        classes: [...d.classes, {
          id: newId,
          name,
          students: src.students.map(s => ({
            ...s,
            id: uid()
          }))
        }]
      };
    });
    setExpanded(e => ({
      ...e,
      [newId]: true
    }));
    setDupFor(null);
    setToast(`Classe « ${name} » créée`);
  }
  function deleteClass(id) {
    setData(d => ({
      ...d,
      classes: d.classes.filter(c => c.id !== id)
    }));
    setConfirmDelete(null);
  }

  // ---- élèves ----
  function addStudent(classId) {
    const dr = addDraft[classId] || {};
    const prenom = (dr.prenom || "").trim(),
      nom = (dr.nom || "").trim();
    if (!prenom && !nom) return;
    setData(d => ({
      ...d,
      classes: d.classes.map(c => c.id === classId ? {
        ...c,
        students: sortStudents([...c.students, {
          id: uid(),
          prenom,
          nom,
          sexe: dr.sexe || ""
        }])
      } : c)
    }));
    setAddDraft(a => ({
      ...a,
      [classId]: {
        prenom: "",
        nom: "",
        sexe: dr.sexe || ""
      }
    }));
  }
  function saveEdit(classId, studentId) {
    setData(d => ({
      ...d,
      classes: d.classes.map(c => c.id === classId ? {
        ...c,
        students: sortStudents(c.students.map(s => s.id === studentId ? {
          ...s,
          prenom: editDraft.prenom.trim(),
          nom: editDraft.nom.trim(),
          sexe: editDraft.sexe
        } : s))
      } : c)
    }));
    setEditingStudent(null);
  }
  function deleteStudent(classId, studentId) {
    setData(d => ({
      ...d,
      classes: d.classes.map(c => c.id === classId ? {
        ...c,
        students: c.students.filter(s => s.id !== studentId)
      } : c)
    }));
  }

  // Remplace ou complète une liste en gardant les identifiants des élèves déjà connus
  function mergeIntoClass(target, incomingStudents, replace, otherIds) {
    const previous = target.students;
    const list = replace ? [] : [...previous];
    incomingStudents.forEach(raw => {
      const s = parseIncomingStudent(raw);
      if (!s.prenom && !s.nom) return;
      const display = normalize(sName(s));
      if (list.some(st => normalize(sName(st)) === display)) return;
      const prev = previous.find(st => s.id && st.id === s.id || normalize(sName(st)) === display);
      const id = prev ? prev.id : s.id && !otherIds.has(s.id) ? s.id : uid();
      otherIds.add(id);
      list.push(prev ? {
        ...prev,
        prenom: s.prenom,
        nom: s.nom,
        sexe: s.sexe || prev.sexe || ""
      } : {
        id,
        prenom: s.prenom,
        nom: s.nom,
        sexe: s.sexe
      });
    });
    target.students = sortStudents(list);
  }

  // ---- texte collé ----
  function confirmPaste() {
    const items = parsePastedList(pasteText);
    if (!items.length) {
      setToast("Aucun élève reconnu");
      return;
    }
    setData(d => {
      const classes = d.classes.map(c => ({
        ...c,
        students: [...c.students]
      }));
      const target = classes.find(c => c.id === pasteFor);
      if (!target) return d;
      const otherIds = new Set();
      classes.forEach(c => {
        if (c !== target) c.students.forEach(s => otherIds.add(s.id));
      });
      mergeIntoClass(target, items, pasteMode === "replace", otherIds);
      return {
        ...d,
        classes
      };
    });
    setToast(`${items.length} élève(s) traité(s)`);
    setPasteFor(null);
    setPasteText("");
  }

  // ---- export / import ----
  function download(payload, filename) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
  function rosterPayload(classes) {
    return {
      app: "roster-export",
      version: 2,
      exportedAt: todayISO(),
      classes: classes.map(c => ({
        id: c.id,
        name: c.name,
        students: c.students.map(s => ({
          id: s.id,
          prenom: s.prenom || "",
          nom: s.nom || "",
          sexe: s.sexe || "",
          name: sName(s)
        }))
      }))
    };
  }
  function exportAll() {
    download(rosterPayload(data.classes), `liste-eleves-${new Date().toISOString().slice(0, 10)}.json`);
    setToast("Toutes les listes exportées");
  }
  function exportOne(c) {
    download(rosterPayload([c]), `liste-${normalize(c.name).replace(/[^a-z0-9]+/g, "-") || "classe"}.json`);
    setToast(`Liste « ${c.name} » exportée`);
  }
  function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const list = Array.isArray(parsed.classes) ? parsed.classes : null;
        if (!list || !list.every(c => typeof c.name === "string" && Array.isArray(c.students))) {
          setImportError("Ce fichier ne ressemble pas à une liste d'élèves valide.");
          return;
        }
        const existing = list.filter(c => data.classes.some(x => normalize(x.name) === normalize(c.name))).map(c => c.name.trim());
        setPendingImport({
          list,
          existing
        });
      } catch (err) {
        setImportError("Impossible de lire ce fichier (format JSON invalide).");
      }
    };
    reader.readAsText(file);
  }
  function confirmImport() {
    let created = 0,
      replaced = 0;
    setData(d => {
      const classes = d.classes.map(c => ({
        ...c,
        students: [...c.students]
      }));
      pendingImport.list.forEach(inc => {
        const name = (inc.name || "").trim();
        if (!name) return;
        let target = classes.find(c => normalize(c.name) === normalize(name));
        if (!target) {
          target = {
            id: inc.id && !classes.some(c => c.id === inc.id) ? inc.id : uid(),
            name,
            students: []
          };
          classes.push(target);
          created++;
        } else replaced++;
        const otherIds = new Set();
        classes.forEach(c => {
          if (c !== target) c.students.forEach(s => otherIds.add(s.id));
        });
        mergeIntoClass(target, inc.students || [], true, otherIds);
      });
      return {
        ...d,
        classes
      };
    });
    setPendingImport(null);
    setToast(`Import terminé : ${created} classe(s) créée(s), ${replaced} liste(s) remplacée(s)`);
  }

  // ---- sauvegarde complète ----
  function exportBackup() {
    download({
      app: "listes-eleves",
      version: 1,
      exportedAt: todayISO(),
      data
    }, `listes-eleves-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`);
    setToast("Sauvegarde exportée");
  }
  function onBackupFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const p = JSON.parse(reader.result);
        if (p && p.app === "listes-eleves" && p.data && Array.isArray(p.data.classes)) setPendingBackup(p.data);else setImportError("Ce fichier n'est pas une sauvegarde de cette application. Pour importer des listes, utilise « Importer des listes ».");
      } catch (err) {
        setImportError("Impossible de lire ce fichier.");
      }
    };
    reader.readAsText(file);
  }
  const classToDelete = data.classes.find(c => c.id === confirmDelete);
  return /*#__PURE__*/React.createElement("div", {
    className: "app"
  }, /*#__PURE__*/React.createElement("style", null, CSS), /*#__PURE__*/React.createElement("header", {
    className: "top"
  }, /*#__PURE__*/React.createElement("h1", null, "Listes d'élèves"), /*#__PURE__*/React.createElement("p", null, data.classes.length, " classe", data.classes.length > 1 ? "s" : "", " · ", totalStudents, " élève", totalStudents > 1 ? "s" : "")), /*#__PURE__*/React.createElement("main", {
    className: "content"
  }, /*#__PURE__*/React.createElement("div", {
    className: "card"
  }, /*#__PURE__*/React.createElement("h2", null, "Échanger avec les autres applications"), /*#__PURE__*/React.createElement("p", {
    className: "sub"
  }, "Même format que Carnet de punitions, Tirage au sort, Suivi Élèves et Formul'Éclair. Importer une classe déjà présente remplace sa liste, sans toucher aux historiques des autres applications."), /*#__PURE__*/React.createElement("div", {
    className: "row"
  }, /*#__PURE__*/React.createElement("button", {
    className: "btn btn-primary",
    onClick: exportAll
  }, "⇩ Exporter toutes les listes"), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-gold",
    onClick: () => fileRef.current && fileRef.current.click()
  }, "⇧ Importer des listes")), /*#__PURE__*/React.createElement("input", {
    ref: fileRef,
    type: "file",
    accept: "application/json,.json",
    style: {
      display: "none"
    },
    onChange: onFile
  })), /*#__PURE__*/React.createElement("div", {
    className: "card"
  }, /*#__PURE__*/React.createElement("div", {
    className: "row"
  }, /*#__PURE__*/React.createElement("input", {
    className: "input grow",
    placeholder: "Nom de la classe (ex : 4°B maths)",
    value: newClass,
    onChange: e => setNewClass(e.target.value),
    onKeyDown: e => e.key === "Enter" && addClass()
  }), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-primary",
    onClick: addClass
  }, "+ Classe"))), data.classes.length === 0 && /*#__PURE__*/React.createElement("p", {
    className: "sub center"
  }, "Crée ta première classe, ou importe un fichier de liste."), data.classes.map(c => {
    const open = !!expanded[c.id];
    const dr = addDraft[c.id] || {
      prenom: "",
      nom: "",
      sexe: ""
    };
    return /*#__PURE__*/React.createElement("div", {
      key: c.id,
      className: "card class"
    }, /*#__PURE__*/React.createElement("button", {
      className: "class-head",
      onClick: () => toggle(c.id)
    }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("span", {
      className: "chev"
    }, open ? "▾" : "▸"), " ", /*#__PURE__*/React.createElement("b", null, c.name)), /*#__PURE__*/React.createElement("span", {
      className: "count"
    }, c.students.length, " élève", c.students.length > 1 ? "s" : "")), open && /*#__PURE__*/React.createElement("div", {
      className: "class-body"
    }, /*#__PURE__*/React.createElement("div", {
      className: "actions"
    }, /*#__PURE__*/React.createElement("button", {
      className: "link",
      onClick: () => {
        setRenameFor(renameFor === c.id ? null : c.id);
        setRenameVal(c.name);
      }
    }, "Renommer"), /*#__PURE__*/React.createElement("button", {
      className: "link",
      onClick: () => {
        setDupFor(dupFor === c.id ? null : c.id);
        setDupName(c.name + " (copie)");
      }
    }, "Dupliquer"), /*#__PURE__*/React.createElement("button", {
      className: "link",
      onClick: () => {
        setPasteFor(c.id);
        setPasteText("");
        setPasteMode("replace");
      }
    }, "Coller une liste"), /*#__PURE__*/React.createElement("button", {
      className: "link",
      onClick: () => exportOne(c)
    }, "Exporter"), /*#__PURE__*/React.createElement("button", {
      className: "link danger",
      onClick: () => setConfirmDelete(c.id)
    }, "Supprimer")), renameFor === c.id && /*#__PURE__*/React.createElement("div", {
      className: "row box"
    }, /*#__PURE__*/React.createElement("input", {
      className: "input grow",
      value: renameVal,
      onChange: e => setRenameVal(e.target.value)
    }), /*#__PURE__*/React.createElement("button", {
      className: "btn btn-primary",
      onClick: () => renameClass(c.id)
    }, "OK"), /*#__PURE__*/React.createElement("button", {
      className: "btn",
      onClick: () => setRenameFor(null)
    }, "Annuler")), dupFor === c.id && /*#__PURE__*/React.createElement("div", {
      className: "box"
    }, /*#__PURE__*/React.createElement("p", {
      className: "sub"
    }, "Copie la liste sous un autre nom (ex : « 4°B SNT »). Les copies ont de nouveaux élèves indépendants."), /*#__PURE__*/React.createElement("div", {
      className: "row"
    }, /*#__PURE__*/React.createElement("input", {
      className: "input grow",
      value: dupName,
      onChange: e => setDupName(e.target.value)
    }), /*#__PURE__*/React.createElement("button", {
      className: "btn btn-primary",
      onClick: () => duplicateClass(c.id)
    }, "Dupliquer"), /*#__PURE__*/React.createElement("button", {
      className: "btn",
      onClick: () => setDupFor(null)
    }, "Annuler"))), c.students.map(s => {
      if (editingStudent === s.id) {
        return /*#__PURE__*/React.createElement("div", {
          key: s.id,
          className: "box"
        }, /*#__PURE__*/React.createElement("div", {
          className: "row"
        }, /*#__PURE__*/React.createElement("input", {
          className: "input grow",
          placeholder: "Prénom",
          value: editDraft.prenom,
          onChange: e => setEditDraft(d => ({
            ...d,
            prenom: e.target.value
          }))
        }), /*#__PURE__*/React.createElement("select", {
          className: "input sexe",
          value: editDraft.sexe,
          onChange: e => setEditDraft(d => ({
            ...d,
            sexe: e.target.value
          }))
        }, /*#__PURE__*/React.createElement("option", {
          value: ""
        }, "—"), /*#__PURE__*/React.createElement("option", {
          value: "M"
        }, "M"), /*#__PURE__*/React.createElement("option", {
          value: "F"
        }, "F"))), /*#__PURE__*/React.createElement("div", {
          className: "row"
        }, /*#__PURE__*/React.createElement("input", {
          className: "input grow",
          placeholder: "Nom",
          value: editDraft.nom,
          onChange: e => setEditDraft(d => ({
            ...d,
            nom: e.target.value
          }))
        }), /*#__PURE__*/React.createElement("button", {
          className: "btn btn-primary",
          onClick: () => saveEdit(c.id, s.id)
        }, "✓ OK"), /*#__PURE__*/React.createElement("button", {
          className: "btn",
          onClick: () => setEditingStudent(null)
        }, "Annuler")));
      }
      return /*#__PURE__*/React.createElement("div", {
        key: s.id,
        className: "student"
      }, /*#__PURE__*/React.createElement("span", {
        className: "sname"
      }, sNameRev(s)), s.sexe && /*#__PURE__*/React.createElement("span", {
        className: "tag"
      }, s.sexe), /*#__PURE__*/React.createElement("button", {
        className: "icon",
        "aria-label": "Modifier",
        onClick: () => {
          setEditingStudent(s.id);
          setEditDraft({
            prenom: s.prenom || "",
            nom: s.nom || "",
            sexe: s.sexe || ""
          });
        }
      }, "✎"), /*#__PURE__*/React.createElement("button", {
        className: "icon danger",
        "aria-label": "Supprimer",
        onClick: () => deleteStudent(c.id, s.id)
      }, "✕"));
    }), /*#__PURE__*/React.createElement("div", {
      className: "box"
    }, /*#__PURE__*/React.createElement("div", {
      className: "row"
    }, /*#__PURE__*/React.createElement("input", {
      className: "input grow",
      placeholder: "Prénom",
      value: dr.prenom,
      onChange: e => setAddDraft(a => ({
        ...a,
        [c.id]: {
          ...dr,
          prenom: e.target.value
        }
      }))
    }), /*#__PURE__*/React.createElement("select", {
      className: "input sexe",
      value: dr.sexe,
      onChange: e => setAddDraft(a => ({
        ...a,
        [c.id]: {
          ...dr,
          sexe: e.target.value
        }
      }))
    }, /*#__PURE__*/React.createElement("option", {
      value: ""
    }, "—"), /*#__PURE__*/React.createElement("option", {
      value: "M"
    }, "M"), /*#__PURE__*/React.createElement("option", {
      value: "F"
    }, "F"))), /*#__PURE__*/React.createElement("div", {
      className: "row"
    }, /*#__PURE__*/React.createElement("input", {
      className: "input grow",
      placeholder: "Nom",
      value: dr.nom,
      onChange: e => setAddDraft(a => ({
        ...a,
        [c.id]: {
          ...dr,
          nom: e.target.value
        }
      })),
      onKeyDown: e => e.key === "Enter" && addStudent(c.id)
    }), /*#__PURE__*/React.createElement("button", {
      className: "btn btn-primary",
      onClick: () => addStudent(c.id)
    }, "+ Élève")))));
  }), /*#__PURE__*/React.createElement("div", {
    className: "card"
  }, /*#__PURE__*/React.createElement("h2", null, "Sauvegarde de cette application"), /*#__PURE__*/React.createElement("p", {
    className: "sub"
  }, "Copie complète des classes, à restaurer sur un autre appareil."), /*#__PURE__*/React.createElement("div", {
    className: "row"
  }, /*#__PURE__*/React.createElement("button", {
    className: "btn",
    onClick: exportBackup
  }, "⇩ Sauvegarder"), /*#__PURE__*/React.createElement("button", {
    className: "btn",
    onClick: () => backupRef.current && backupRef.current.click()
  }, "⇧ Restaurer")), /*#__PURE__*/React.createElement("input", {
    ref: backupRef,
    type: "file",
    accept: "application/json,.json",
    style: {
      display: "none"
    },
    onChange: onBackupFile
  }))), /*#__PURE__*/React.createElement(ConfirmModal, {
    open: !!classToDelete,
    title: classToDelete ? `Supprimer « ${classToDelete.name} » ?` : "",
    message: "La liste est supprimée ici. Les historiques des autres applications ne sont pas touchés.",
    confirmLabel: "Supprimer",
    danger: true,
    onCancel: () => setConfirmDelete(null),
    onConfirm: () => deleteClass(confirmDelete)
  }), /*#__PURE__*/React.createElement(ConfirmModal, {
    open: !!pendingImport,
    title: "Importer ces listes ?",
    message: pendingImport && pendingImport.existing.length ? `Ces classes existent déjà et leur liste sera REMPLACÉE : ${pendingImport.existing.join(", ")}. Les autres classes du fichier sont créées.` : "Les classes du fichier seront créées.",
    confirmLabel: "Importer",
    onCancel: () => setPendingImport(null),
    onConfirm: confirmImport
  }), /*#__PURE__*/React.createElement(ConfirmModal, {
    open: !!pendingBackup,
    title: "Restaurer la sauvegarde ?",
    message: "Toutes les classes actuelles seront remplacées par celles de la sauvegarde.",
    confirmLabel: "Restaurer",
    danger: true,
    onCancel: () => setPendingBackup(null),
    onConfirm: () => {
      setData(pendingBackup);
      setPendingBackup(null);
      setToast("Sauvegarde restaurée");
    }
  }), /*#__PURE__*/React.createElement(ConfirmModal, {
    open: !!importError,
    title: "Import impossible",
    message: importError || "",
    confirmLabel: "OK",
    onCancel: () => setImportError(null),
    onConfirm: () => setImportError(null)
  }), /*#__PURE__*/React.createElement(ConfirmModal, {
    open: !!pasteFor,
    title: "Coller une liste",
    confirmLabel: "Valider",
    onCancel: () => setPasteFor(null),
    onConfirm: confirmPaste
  }, /*#__PURE__*/React.createElement("p", {
    className: "sub"
  }, "Un élève par ligne : « Prénom Nom », ou « Nom;Prénom;M » (séparateur ; , ou tabulation, sexe facultatif). Tu peux copier-coller depuis un tableur."), /*#__PURE__*/React.createElement("textarea", {
    className: "input area",
    rows: 7,
    value: pasteText,
    onChange: e => setPasteText(e.target.value),
    placeholder: "Martin;Léa;F\nDurand;Hugo;M"
  }), /*#__PURE__*/React.createElement("div", {
    className: "row",
    style: {
      marginTop: 8
    }
  }, /*#__PURE__*/React.createElement("label", {
    className: "radio"
  }, /*#__PURE__*/React.createElement("input", {
    type: "radio",
    checked: pasteMode === "replace",
    onChange: () => setPasteMode("replace")
  }), " Remplacer la liste"), /*#__PURE__*/React.createElement("label", {
    className: "radio"
  }, /*#__PURE__*/React.createElement("input", {
    type: "radio",
    checked: pasteMode === "add",
    onChange: () => setPasteMode("add")
  }), " Ajouter à la liste"))), toast && /*#__PURE__*/React.createElement("div", {
    className: "toast"
  }, toast));
}
const CSS = `
  :root { --bg:#F3F5FB; --card:#fff; --ink:#26332D; --green:#34499F; --gold:#C9962B; --line:#E7DFC9; --red:#C0483F; --muted:#6B746F; }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; background: var(--bg); }
  .app { min-height: 100vh; background: var(--bg); color: var(--ink); font-family: -apple-system, "Helvetica Neue", sans-serif; padding-bottom: calc(40px + env(safe-area-inset-bottom)); }
  .top { background: var(--green); color: #fff; padding: calc(16px + env(safe-area-inset-top)) 18px 16px; }
  .top h1 { margin: 0; font-family: Georgia, serif; font-size: 24px; }
  .top p { margin: 4px 0 0; opacity: .8; font-size: 14px; }
  .content { max-width: 640px; margin: 0 auto; padding: 14px 14px 0; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 14px; margin-bottom: 12px; }
  .card h2 { margin: 0 0 6px; font-size: 16px; font-family: Georgia, serif; color: var(--green); }
  .sub { color: var(--muted); font-size: 14px; margin: 0 0 10px; line-height: 1.4; }
  .center { text-align: center; }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; }
  .row:last-child { margin-bottom: 0; }
  .grow { flex: 1; min-width: 0; }
  .input { font-size: 16px; min-height: 44px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: #fff; color: var(--ink); font-family: inherit; }
  .area { width: 100%; padding: 10px 12px; }
  .sexe { width: 70px; }
  .btn { min-height: 44px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--line); background: #fff; color: var(--ink); font-size: 15px; font-family: inherit; cursor: pointer; }
  .btn-primary { background: var(--green); color: #fff; border-color: var(--green); }
  .btn-gold { background: var(--gold); color: #fff; border-color: var(--gold); }
  .btn-danger { background: var(--red); color: #fff; border-color: var(--red); }
  .class-head { width: 100%; min-height: 48px; display: flex; justify-content: space-between; align-items: center; background: none; border: none; font-size: 17px; color: var(--ink); font-family: inherit; padding: 0; cursor: pointer; text-align: left; }
  .chev { color: var(--gold); display: inline-block; width: 16px; }
  .count { color: var(--muted); font-size: 14px; }
  .class-body { border-top: 1px solid var(--line); margin-top: 8px; padding-top: 6px; }
  .actions { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-bottom: 6px; }
  .link { background: none; border: none; color: var(--green); text-decoration: underline; font-size: 14px; min-height: 44px; padding: 0; font-family: inherit; cursor: pointer; }
  .link.danger, .icon.danger { color: var(--red); }
  .box { background: #FAF7EE; border: 1px solid var(--line); border-radius: 10px; padding: 10px; margin: 6px 0; }
  .student { display: flex; align-items: center; gap: 8px; min-height: 46px; border-bottom: 1px solid var(--line); }
  .sname { flex: 1; }
  .tag { font-size: 12px; color: var(--muted); border: 1px solid var(--line); border-radius: 6px; padding: 1px 6px; }
  .icon { width: 44px; height: 44px; background: none; border: none; font-size: 18px; color: var(--green); cursor: pointer; }
  .radio { font-size: 14px; display: flex; align-items: center; gap: 6px; min-height: 44px; }
  .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.45); display: flex; align-items: center; justify-content: center; padding: 18px; z-index: 50; }
  .modal { background: #fff; border-radius: 16px; padding: 18px; width: 100%; max-width: 420px; max-height: 90vh; overflow: auto; }
  .modal h3 { margin: 0 0 8px; font-family: Georgia, serif; color: var(--green); }
  .modal p { margin: 0 0 12px; line-height: 1.4; }
  .modal-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
  .toast { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(20px + env(safe-area-inset-bottom)); background: var(--green); color: #fff; padding: 12px 18px; border-radius: 12px; font-size: 14px; z-index: 60; max-width: 90vw; text-align: center; }
`;
const rootEl = document.getElementById("root");
ReactDOM.createRoot(rootEl).render(React.createElement(App));
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}
