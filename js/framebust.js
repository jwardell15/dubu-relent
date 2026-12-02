// Clickjacking protection: refuse to render inside a frame.
if (window.self !== window.top) { try { window.top.location = window.self.location; } catch (e) { document.documentElement.style.display = 'none'; } }
else document.documentElement.classList.add('unframed');
