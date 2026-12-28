'use strict';
// « Interroger le Tour » (story 52.1), éditeur local : la zone n'apparaît que
// si le serveur dit la clé disponible. La réponse est posée en texte seul.

document.addEventListener('DOMContentLoaded', async () => {
  const section = document.getElementById('demander-section');
  if (!section) return;
  try {
    const { disponible } = await EF.api('/api/claude/demander');
    if (!disponible) return;
  } catch { return; }
  section.hidden = false;
  const bouton = document.getElementById('btn-demander');
  const msg = document.getElementById('demander-msg');
  const sortie = document.getElementById('demander-reponse');
  bouton.addEventListener('click', async () => {
    const question = document.getElementById('demander-texte').value.trim();
    if (question.length < 3) { msg.textContent = 'Écrivez votre question.'; return; }
    bouton.disabled = true;
    msg.textContent = 'Lecture des itinéraires…';
    sortie.textContent = '';
    try {
      const r = await EF.api('/api/claude/demander', { method: 'POST', body: { question }, timeoutMs: 180000 });
      sortie.textContent = r.reponse;
      msg.textContent = `Lu dans les itinéraires transcrits${r.cout_usd == null ? '' : ` · ${EF.dec(r.cout_usd.toFixed(3))} $`}.`;
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      bouton.disabled = false;
    }
  });
});
