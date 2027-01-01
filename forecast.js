import { progressForecast } from './study.js';

export function setupForecast(byId, node, getProgress) {
  // Progress dialog — scenario inputs never write to saved progress.
  const forecastMonth = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' });
  const progressTabs = [...document.querySelectorAll('.progress-tabs button')];
  let forecast;

  function selectProgressTab(selected) {
    for (const tab of progressTabs) {
      const active = tab === selected;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute('aria-selected', String(active));
      byId(tab.getAttribute('aria-controls')).hidden = !active;
    }
    byId('progress').scrollTop = 0;
    if (selected === byId('forecast-tab')) renderForecast();
  }

  for (const tab of progressTabs) {
    tab.onclick = () => selectProgressTab(tab);
    tab.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - progressTabs.indexOf(tab);
      progressTabs[index].focus();
      selectProgressTab(progressTabs[index]);
    };
  }

  function forecastInput(id) {
    const input = byId(id);
    return input.validity.valid && Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : null;
  }

  function timeLeft(days) {
    if (days === null) return '—';
    if (!days) return 'Ready';
    if (days > 36500) return '100+ years';
    const [unit, length] = days < 14 ? ['day', 1] : days < 60 ? ['week', 7] :
      days < 730 ? ['month', 30.44] : ['year', 365.25];
    const amount = length > 365 ? Math.round(days / length * 10) / 10 : Math.round(days / length);
    return amount + ' ' + unit + (amount === 1 ? '' : 's');
  }

  function renderComparison() {
    const rate = forecastInput('forecast-rate');
    for (const button of byId('rate-options').children) {
      button.setAttribute('aria-pressed', String(rate === Number(button.textContent)));
    }
    byId('rate-heading').textContent = rate ? rate + '/day' : '—';
    const rows = forecast.grades.map(grade => {
      const row = node('tr', '');
      row.append(node('th', grade.label));
      for (const days of [grade.finish(forecast.pace), grade.finish(rate)]) {
        const cell = node('td', grade.complete ? '✓' : timeLeft(days));
        if (grade.complete) cell.setAttribute('aria-label', 'Complete');
        row.append(cell);
      }
      return row;
    });
    byId('forecast-rows').replaceChildren(...rows);
    const last = forecast.grades.at(-1);
    function finishDate(days) {
      if (days === null || days > 36500) return timeLeft(days);
      const date = new Date(forecast.now);
      date.setDate(date.getDate() + days);
      return forecastMonth.format(date);
    }
    byId('current-finish').textContent = finishDate(last.finish(forecast.pace));
    byId('rate-finish').textContent = rate ? finishDate(last.finish(rate)) : '—';
  }

  function renderGoal() {
    const months = forecastInput('goal-months');
    const date = new Date(forecast.now);
    const originalDay = date.getDate();
    date.setMonth(date.getMonth() + months + 1, 0);
    date.setDate(Math.min(originalDay, date.getDate()));
    const valid = months && Number.isFinite(date.getTime());
    const days = Math.round((date - forecast.now) / 86400000);
    const required = valid ? forecast.grades.at(-1).required(days) : null;
    byId('goal-rate').textContent = valid ? (required ?? 'Too soon') : '—';
    byId('goal-finish').textContent = required === null ? '—' : forecastMonth.format(date);
  }

  function renderForecast() {
    forecast = progressForecast(getProgress());
    const { gained, lost, learned, pace } = forecast;
    const average = value => Number(value.toFixed(2)).toString();
    byId('daily-total').textContent = average(pace) + ' net levels/day';
    byId('daily-split').textContent = average(gained) + ' gained · ' + average(lost) + ' lost';
    byId('daily-pace').textContent = average(learned) + ' memorized/day';
    renderComparison();
    renderGoal();
  }

  byId('forecast-rate').oninput = renderComparison;
  byId('goal-months').oninput = renderGoal;
  for (const button of byId('rate-options').children) {
    button.onclick = () => {
      byId('forecast-rate').value = button.textContent;
      renderComparison();
    };
  }

  return { selectProgressTab, renderForecast };
}
