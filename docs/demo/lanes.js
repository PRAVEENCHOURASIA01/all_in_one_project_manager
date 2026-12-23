import { make, icon, fill, write } from './page.js';
import { bump } from './motion.js';

const LANES = [['todo', 'To do', 'Nothing is waiting'], ['doing', 'Doing', 'Drag here what you are working on'], ['done', 'Done', 'Finished tasks land here']];
export const laneOf = item => item.done ? 'done' : item.doing ? 'doing' : 'todo';
export const laneName = lane => LANES.find(([key]) => key === lane)[1];

export function lanes({ create, update, fixed }) {
  const parts = LANES.map(([key, name, empty]) => {
    const count = make('small'), list = make('ul', { class: `tasks${fixed ? ' fixed' : ''}` }), rest = make('p', { class: 'lane-rest' });
    return { key, count, list, rest, root: make('section', { class: 'lane', 'data-lane': key, 'aria-label': name }, make('header', {}, make('i', { class: 'spot' }), make('h2', {}, name), count), list, make('p', { class: 'lane-empty' }, empty), rest) };
  });
  const root = make('div', { class: 'lanes-room' }, make('div', { class: 'lanes' }, parts.map(part => part.root)));
  return {
    root,
    update(items, more = 0) {
      for (const { key, count, list, rest } of parts) {
        const mine = items.filter(item => laneOf(item) === key), before = count.textContent, all = mine.length + (key === 'done' ? more : 0);
        write(count, all ? String(all) : '');
        if (before && count.textContent && before !== count.textContent) bump(count);
        write(rest, key === 'done' && more ? `and ${more} more` : '');
        fill(list, mine, item => `i:${item.id}`, create, update);
      }
    },
  };
}

export function ways(change) {
  const root = make('div', { class: 'choice layouts', role: 'radiogroup', 'aria-label': 'Show the tasks as' }, [['list', 'List', 'rows'], ['board', 'Board', 'lanes']].map(([value, name, sign]) => make('button', { type: 'button', role: 'radio', value, title: value === 'board' ? 'Three columns: To do, Doing, Done' : 'One list', onclick: () => change(value === 'board') }, icon(sign), make('span', {}, name))));
  return { root, update: board => { for (const button of root.children) button.setAttribute('aria-checked', String((button.value === 'board') === board)); } };
}
