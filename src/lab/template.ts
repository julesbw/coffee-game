export const LAB_TEMPLATE = `
  <div class="lab-app">
    <header class="lab-header">
      <div>
        <p class="lab-overline">☕ CAFÉ IMPERIO · DEVELOPMENT TOOL</p>
        <h1>Barista Lab</h1>
        <p class="lab-subtitle">Play, tune, simulate, and replay the production barista engine without touching a real café.</p>
      </div>
      <a class="lab-back" href="/">↩ Back to café</a>
    </header>

    <main class="lab-layout">
      <aside class="lab-panel lab-controls" aria-label="Barista Lab configuration">
        <div class="lab-section-heading"><div><p class="lab-overline">TEST CONFIGURATION</p><h2>Recipe setup</h2></div><span class="lab-chip">LOCAL ONLY</span></div>
        <label class="lab-field">Drink
          <select id="lab-drink"></select>
        </label>
        <label class="lab-field">Ticket customization
          <select id="lab-customization">
            <option value="normal">Recipe original</option>
            <option value="extra-shot">⚡ Extra shot</option>
            <option value="no-foam">🌬️ No foam</option>
          </select>
        </label>

        <div class="lab-divider"></div>
        <div class="lab-section-heading"><div><p class="lab-overline">TUNING OVERRIDES</p><h2>Difficulty</h2></div><button type="button" class="lab-link-button" id="lab-reset-tuning">Production defaults</button></div>
        <p class="lab-note">Values are per-attempt overrides. Defaults preserve production balance exactly.</p>
        <label class="lab-field lab-range-field">Band width <output id="lab-band-value">×1.00</output>
          <input id="lab-band" type="range" min="0.25" max="3" step="0.05" value="1">
        </label>
        <label class="lab-field lab-range-field">Drift speed <output id="lab-drift-value">×1.00</output>
          <input id="lab-drift" type="range" min="0" max="3" step="0.05" value="1">
        </label>
        <label class="lab-field">Layer count
          <select id="lab-layers"></select>
        </label>
        <label class="lab-field">Time limit <span class="lab-inline-hint">seconds, blank = production</span>
          <input id="lab-time" type="number" min="1" max="600" step="1" placeholder="Production default">
        </label>
        <label class="lab-field lab-range-field">Error penalty <output id="lab-penalty-value">×1.00</output>
          <input id="lab-penalty" type="range" min="0" max="4" step="0.05" value="1">
        </label>
        <label class="lab-field">Manual seed <span class="lab-inline-hint">same seed = same target</span>
          <input id="lab-seed" type="number" min="1" step="1" value="1001">
        </label>
        <button type="button" class="lab-button lab-button-primary" id="lab-start">▶ Start / restart attempt <kbd>N</kbd></button>

        <div class="lab-divider"></div>
        <div class="lab-section-heading"><div><p class="lab-overline">HEADLESS MODE</p><h2>Automated simulation</h2></div><span class="lab-chip lab-chip-muted">NOT HUMAN DATA</span></div>
        <p class="lab-note">Simulation results are labeled separately and must not be interpreted as measurements of human difficulty.</p>
        <div class="lab-two-columns">
          <label class="lab-field">Attempts<input id="lab-sim-attempts" type="number" min="1" max="1000" step="1" value="10"></label>
          <label class="lab-field">Seed<input id="lab-sim-seed" type="number" min="1" step="1" value="9001"></label>
        </div>
        <label class="lab-field lab-range-field">Agent accuracy <output id="lab-sim-accuracy-value">80%</output>
          <input id="lab-sim-accuracy" type="range" min="0" max="100" step="1" value="80">
        </label>
        <label class="lab-field">Agent skill
          <select id="lab-sim-skill"><option value="novice">Novice</option><option value="trained" selected>Trained</option><option value="expert">Expert</option></select>
        </label>
        <button type="button" class="lab-button lab-button-secondary" id="lab-simulate">♻ Run automated attempts</button>
        <div class="lab-export-row"><button type="button" class="lab-button lab-button-quiet" id="lab-export-json">⬇ JSON</button><button type="button" class="lab-button lab-button-quiet" id="lab-export-csv">⬇ CSV</button></div>
      </aside>

      <section class="lab-panel lab-stage" aria-label="Barista Lab workstation">
        <div class="lab-stage-header"><div><p class="lab-overline">INTERACTIVE WORKSTATION</p><h2>Prepare the ticket</h2></div><div class="lab-clock" id="lab-clock">—</div></div>
        <div class="lab-ticket" id="lab-ticket">Select a drink and start an attempt.</div>
        <div class="lab-stage-meta"><span id="lab-mode">No active attempt</span><span id="lab-seed-readout">Seed —</span><span id="lab-tuning-readout">Production defaults</span></div>
        <div class="lab-step-row" id="lab-steps"></div>
        <div class="lab-play-area">
          <div class="lab-cup-pane"><div class="lab-cup-title">YOUR CUP</div><canvas id="lab-canvas" width="160" height="220" aria-label="Barista Lab cup visualization"></canvas><div class="lab-cup-status" id="lab-cup-status">No active ticket</div><div class="lab-stability-track"><div id="lab-stability-fill"></div></div><div class="lab-cup-stability">Stability <b id="lab-stability-number">—</b></div></div>
          <div class="lab-work-controls">
            <div id="lab-stage-empty" class="lab-empty-stage"><strong>Ready for a controlled experiment.</strong><p>Choose any recipe, including locked recipes, then start an attempt. Nothing here is written to the café saves.</p></div>
            <div id="lab-pour-part" class="lab-part" hidden><b id="lab-pour-instruction">Choose the next bottle</b><p class="lab-help" id="lab-pour-caption">Use the same layer controls as production.</p><div class="lab-bottle-list" id="lab-bottle-list"></div><div class="lab-action-row"><button type="button" class="lab-button lab-pour-button" id="lab-pour-hold">🫗 Hold to pour <small>or hold SPACE</small></button><button type="button" class="lab-button lab-button-quiet" id="lab-quick-prep">⚡ Quick prep <kbd>Q</kbd></button></div><p class="lab-note" id="lab-pour-tip">Release near the golden target.</p></div>
            <div id="lab-gauge-part" class="lab-part" hidden><b id="lab-gauge-instruction">Final needle</b><p class="lab-help" id="lab-gauge-help">Stop the needle in the yellow zone using SPACE, ENTER, or the button.</p><div class="lab-gauge"><div class="lab-good-zone" id="lab-good-zone"></div><div class="lab-sweet-zone" id="lab-sweet-zone"></div><div class="lab-needle" id="lab-needle"></div></div><div class="lab-gauge-labels"><span>Early</span><span>🟨 Perfect · 🟩 Good</span><span>Late</span></div></div>
            <div class="lab-action-row lab-bottom-actions"><button type="button" class="lab-button lab-button-primary" id="lab-stop" hidden>✨ Stop needle <kbd>SPACE</kbd></button><button type="button" class="lab-button lab-button-quiet" id="lab-cancel">↩ Cancel attempt <kbd>ESC</kbd></button></div>
            <p class="lab-feedback" id="lab-feedback" role="status" aria-live="polite">Choose a drink to begin.</p>
          </div>
        </div>
        <div class="lab-replay-message" id="lab-replay-message" role="status" aria-live="polite"></div>
        <div class="lab-shortcuts"><span><kbd>N</kbd> start</span><span><kbd>1–6</kbd> bottle</span><span><kbd>SPACE</kbd> pour / stop</span><span><kbd>Q</kbd> quick prep</span><span><kbd>ENTER</kbd> stop</span><span><kbd>ESC</kbd> cancel</span><span><kbd>F</kbd> focus</span></div>
      </section>

      <section class="lab-panel lab-results" aria-label="Barista Lab results">
        <div class="lab-section-heading"><div><p class="lab-overline">MANUAL RESULTS</p><h2>Player attempts</h2></div><span class="lab-chip" id="lab-manual-label">0 saved</span></div>
        <div class="lab-stat-grid"><div><small>Attempts</small><b id="lab-manual-total">0</b></div><div><small>Avg quality</small><b id="lab-manual-quality">—</b></div><div><small>Avg time</small><b id="lab-manual-time">—</b></div><div><small>Payout / sec</small><b id="lab-manual-payout">—</b></div></div>
        <p class="lab-grade-line" id="lab-manual-grades">G0: 0 · G1: 0 · G2: 0 · G3: 0 · G4: 0</p>
        <div class="lab-table-wrap"><table><thead><tr><th>Grade</th><th>Quality</th><th>Accuracy</th><th>Needle phases</th><th>Time</th><th>Payout</th><th>Seed</th><th></th></tr></thead><tbody id="lab-history"></tbody></table></div>

        <div class="lab-divider"></div>
        <div class="lab-section-heading"><div><p class="lab-overline">AUTOMATED RESULTS</p><h2>Simulation batch</h2></div><span class="lab-chip lab-chip-muted">AGENT DATA</span></div>
        <div class="lab-stat-grid"><div><small>Attempts</small><b id="lab-sim-total">0</b></div><div><small>Avg quality</small><b id="lab-sim-quality">—</b></div><div><small>Avg time</small><b id="lab-sim-time">—</b></div><div><small>Payout / sec</small><b id="lab-sim-payout">—</b></div></div>
        <p class="lab-grade-line" id="lab-sim-grades">G0: 0 · G1: 0 · G2: 0 · G3: 0 · G4: 0</p>
        <div class="lab-table-wrap"><table><thead><tr><th>Grade</th><th>Quality</th><th>Accuracy</th><th>Needle phases</th><th>Time</th><th>Payout</th><th>Seed</th></tr></thead><tbody id="lab-sim-history"></tbody></table></div>
      </section>
    </main>
  </div>
`;
