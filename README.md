# InternCircle Project 02 — Interactive To-Do List with LocalStorage

A modern, responsive, and robust task management application built with pure Vanilla HTML5, CSS3, and JavaScript.

## 🌐 Live Demo

**[Open the live To-Do App](https://parinith86604.github.io/Project-02-Todo/)**

---

## 🚀 Features

1. **Add New Tasks**: Quickly input tasks via button click or pressing <kbd>Enter</kbd>.
2. **Task Validation**: Automatically rejects blank or whitespace-only submissions with polite visual feedback.
3. **Mark Completed / Undo**: Toggle tasks between active and done states dynamically.
4. **Line-Through Styling**: Visual styling differentiating active vs. completed tasks.
5. **Delete Individual Tasks**: Remove any task immediately from the list.
6. **Task Filters**: Filter view by **All**, **Active**, and **Done** with dynamic real-time badge counts.
7. **Clear Completed**: One-click cleanup to purge all finished tasks at once.
8. **Remaining Tasks Counter**: Real-time counter showing active tasks remaining (`X left`).
9. **Event Delegation**: Efficient single-listener architecture on the parent `<ul>` element.
10. **Persistent Storage**: Real-time synchronization to browser `localStorage` using `JSON.stringify()`.
11. **Safe Deserialization & Recovery**: Fault-tolerant `JSON.parse()` within `try/catch` protecting against corrupted or malformed storage data.
12. **XSS Protection**: User-entered task text is assigned via `textContent`, safely neutralizing any injected script or HTML payloads.
13. **Responsive Design**: Polished layout optimized for desktop, tablet, and mobile (down to 360px).

---

## 🎨 Color Palette

| Name | Hex Code | Purpose |
| :--- | :--- | :--- |
| **Jet Black** | `#090B10` | App background canvas |
| **Charcoal** | `#111720` | Container surfaces & cards |
| **Cerulean Blue** | `#007BA7` | Primary buttons, active tabs, header icon |
| **Bright Blue** | `#38B8E2` | Accents, highlights, remaining counter |
| **Neon Rose** | `#FF2E74` | Delete actions, error messages, vibrant accents |

---

## 🛠️ Technology Stack

- **HTML5**: Semantic markup (`<main>`, `<header>`, `<form>`, `<ul>`, `<button>`).
- **CSS3**: Modern Flexbox, CSS Custom Properties (variables), Backdrop Blur, media queries.
- **JavaScript (ES6+)**: Vanilla JS DOM scripting, centralized state array (`tasks`), `render()`, `save()`, `load()`.

---

## 📂 File Structure

```
Project-02-Todo/
├── index.html       # Application markup
├── style.css        # Responsive dark UI styling & color scheme
├── app.js           # Central state, event handlers, persistence logic
└── README.md        # Documentation and test run report
```

---

## 🧪 Testing Verification

All 10 required test criteria were executed and verified:
1. **Multiple Tasks Added**: Successfully inserted sequential items.
2. **Keyboard Submission**: Form listens to `submit`, allowing immediate creation via <kbd>Enter</kbd>.
3. **Complete & Undo**: Toggling changes task object state (`done: true/false`), button text (`Done` vs `Undo`), and applies `.done` CSS class.
4. **Task Deletion**: Event delegation captures click and removes target task by unique `id`.
5. **Filter Verification**:
   - `All`: displays entire list.
   - `Active`: displays only incomplete tasks (`!t.done`).
   - `Done`: displays only completed tasks (`t.done`).
6. **Clear Completed**: Removes completed tasks and leaves active items intact.
7. **Batch Test (10+ Tasks)**: Handled smoothly with internal scroll container.
8. **Page Reload Persistence**: Verified task state remains intact across browser reload sessions.
9. **Corrupted LocalStorage Safety**: Corrupt strings (e.g. `localStorage.setItem('tasks', '{corrupted::')`) handled gracefully without crashes.
10. **Responsive Viewport (360px)**: Verified on 360px width mobile layout with zero horizontal overflow.
