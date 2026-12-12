import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { KEY } from '../src/storage/persistence';

const saved = () => JSON.parse(localStorage.getItem(KEY)!);
const flush = () => window.dispatchEvent(new Event('pagehide'));
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const type = async (el: HTMLElement, text: string) => {
  await userEvent.clear(el);
  if (text) await userEvent.type(el, text);
};
const need = () => document.querySelector('.need')!.textContent;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('app', () => {
  it('creates, renames, switches and deletes classes, with undo', async () => {
    render(<App />);
    await click('Start a blank class');
    await type(screen.getByLabelText('Name'), 'Physics');
    await click('New class');
    await type(screen.getByLabelText('Name'), 'English');
    const picker = screen.getByLabelText('Class', { selector: 'select' });
    await userEvent.selectOptions(picker, 'Physics');
    expect(screen.getByLabelText('Name')).toHaveProperty('value', 'Physics');

    await click('Delete class');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete class' }));
    flush();
    expect(saved().classes.map((c: { name: string }) => c.name)).toEqual(['English']);
    await click('Undo');
    flush();
    expect(saved().classes.map((c: { name: string }) => c.name)).toEqual(['Physics', 'English']);
  });

  it('edits categories and assignments and recalculates as you type', async () => {
    render(<App />);
    await click('Start a blank class');
    await userEvent.type(screen.getAllByLabelText('Earned')[0], '45');
    await userEvent.type(screen.getAllByLabelText('Possible')[0], '50');
    expect(document.querySelector('.current-num')!.textContent).toBe('90.00%');

    await click('Add assignment');
    expect(screen.getByLabelText('Assignment')).toBe(document.activeElement);
    expect(need()).toBe('90%');
    await type(screen.getByLabelText('Target grade'), '95');
    expect(need()).toBe('97.5%');
    await type(screen.getByLabelText('Target grade'), '99');
    expect(need()).toBe('103.5%');
    expect(screen.getByText(/isn’t reachable without extra credit/)).toBeTruthy();
    await type(screen.getByLabelText('Points'), '200');
    expect(need()).toBe('101.3%');
    await type(screen.getByLabelText('Points'), '');
    expect(need()).toBe('—');
    expect(screen.getByText('Enter a point value for Assignment 1.')).toBeTruthy();
    await click('50');

    await click('Lock a score');
    await userEvent.type(screen.getByLabelText('Score earned'), '40');
    expect(screen.getByText(/With your locked scores/)).toBeTruthy();
    await click('Solve for it');

    await click('Total points');
    expect(need()).toBe('108%');
    await click('Category weights');

    await click('Add category');
    await type(screen.getAllByLabelText('Category', { selector: 'input' })[2], 'Labs');
    await click('Delete Labs');
    expect(screen.getAllByLabelText('Category', { selector: 'input' })).toHaveLength(2);

    await click('Delete Summative');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete category' }));
    flush();
    expect(saved().classes[0].assignments[0].categoryId).toBe(saved().classes[0].categories[0].id);
    await click('Undo');
    flush();
    expect(saved().classes[0].categories).toHaveLength(2);
    expect(saved().classes[0].assignments[0].categoryId).toBe(saved().classes[0].categories[0].id);

    await click('Delete Assignment 1');
    expect(screen.queryByLabelText('Points')).toBeNull();
    await click('Undo');
    expect(screen.getByLabelText('Points')).toBeTruthy();
  });

  it('keeps data and theme across a reload, without saving what-ifs', async () => {
    const first = render(<App />);
    await click('Try a sample class');
    await userEvent.selectOptions(screen.getByLabelText('Theme'), 'dark');
    await userEvent.type(screen.getByLabelText('Try other points'), '40');
    expect(screen.getByRole('rowheader', { name: '40 pts' })).toBeTruthy();
    flush();
    expect(saved().classes[0].assignments[0].possiblePoints).toBe('100');
    first.unmount();
    render(<App />);
    expect(screen.getByLabelText('Name')).toHaveProperty('value', 'AP Chemistry (sample)');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('exports and imports, and rejects bad files', async () => {
    let exported: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => ((exported = b), 'blob:x'));
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<App />);
    await click('Try a sample class');
    await click('Export backup');
    const text = await exported!.text();

    const input = screen.getByLabelText('Backup file');
    await userEvent.upload(input, new File(['{bad'], 'x.json', { type: 'application/json' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/valid JSON/);

    await userEvent.upload(input, new File([text], 'b.json', { type: 'application/json' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Add classes' }));
    flush();
    expect(new Set(saved().classes.map((c: { id: string }) => c.id)).size).toBe(2);

    await userEvent.upload(input, new File([text], 'b.json', { type: 'application/json' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Replace my classes' }));
    flush();
    expect(saved().classes).toHaveLength(1);
  });

  const otherTab = (value: object) =>
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: JSON.stringify(value) }));
    });

  it('only saves a letter cutoff once you leave the field', async () => {
    render(<App />);
    await click('Try a sample class');
    const a = screen.getByLabelText('A starts at');
    await userEvent.type(a, '{Backspace}{Backspace}');
    flush();
    expect(saved().classes[0].scale.A).toBe(90);
    fireEvent.blur(a);
    expect(a).toHaveProperty('value', '90');
    await type(a, '93');
    fireEvent.blur(a);
    flush();
    expect(saved().classes[0].scale.A).toBe(93);
  });

  it('judges a target by the grade as displayed', async () => {
    render(<App />);
    await click('Start a blank class');
    await userEvent.type(screen.getAllByLabelText('Earned')[0], '89.996');
    await userEvent.type(screen.getAllByLabelText('Possible')[0], '100');
    await click('Add assignment');
    await click('Lock a score');
    await type(screen.getByLabelText('Points'), '0');
    await userEvent.type(screen.getByLabelText('Score earned'), '0');
    expect(screen.getByText(/which meets your 90% target/)).toBeTruthy();
  });

  it('explains a category left out for a missing weight', async () => {
    render(<App />);
    await click('Start a blank class');
    for (const i of [0, 1]) {
      await userEvent.type(screen.getAllByLabelText('Earned')[i], '9');
      await userEvent.type(screen.getAllByLabelText('Possible')[i], '10');
    }
    await userEvent.clear(screen.getAllByLabelText('Weight')[1]);
    expect(screen.getByText(/See below for what’s left out/)).toBeTruthy();
  });

  it('survives another tab deleting the class being deleted', async () => {
    render(<App />);
    await click('Try a sample class');
    await click('Delete class');
    flush();
    await otherTab({ ...saved(), classes: [], activeClassId: null });
    expect(screen.getByText('Find the score you need.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stops saving when another tab has a newer version', async () => {
    render(<App />);
    await click('Try a sample class');
    flush();
    const newer = { schemaVersion: 3, classes: [] };
    localStorage.setItem(KEY, JSON.stringify(newer));
    await otherTab(newer);
    await userEvent.type(screen.getByLabelText('Name'), 'x');
    flush();
    expect(saved()).toEqual(newer);
  });
});
