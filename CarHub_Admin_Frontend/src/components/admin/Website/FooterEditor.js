import React, { useEffect, useRef, useState } from 'react';
import { FaArrowDown, FaArrowUp, FaPlus, FaSave, FaTrash } from 'react-icons/fa';
import { toast } from 'react-toastify';
import LoadingSpinner from '../../common/LoadingSpinner';
import { getFooter, saveFooter } from '../services/website';

// Pages of the customer website (CarHub_Frontend/src/AppRouter.js) a link can go to.
const PAGES = [
  ['/', 'Home'], ['/new-cars', 'New cars'], ['/used-cars', 'Used cars'], ['/accessories', 'Accessories'],
  ['/compare', 'Compare cars'], ['/features', 'Features'], ['/contact', 'Contact'],
  ['/my-vehicles', 'My vehicles / book a service (login)'], ['/purchases', 'My purchases (login)'], ['/settings', 'Account settings (login)'],
];
const isPage = (url) => PAGES.some(([p]) => p === url);
const MAX_COLUMNS = 5;
const MAX_LINKS = 15;

// same rule as the backend (website/models.py check_link)
const badUrl = (url) => /\s/.test(url) || !(/^\/(?![/\\])/.test(url) || /^(https?:\/\/|mailto:|tel:)./i.test(url));

const move = (list, i, step) => {
  const next = [...list];
  [next[i], next[i + step]] = [next[i + step], next[i]];
  return next;
};

const FooterEditor = () => {
  const nextKey = useRef(0);
  const [footer, setFooter] = useState(null);
  const [changed, setChanged] = useState(false);
  const [checked, setChecked] = useState(false); // show what is missing after the first try to save
  const [saving, setSaving] = useState(false);

  // every column and link gets a key, so React keeps the right input when the order changes
  const withKey = (o) => { nextKey.current += 1; return { ...o, key: nextKey.current }; };
  const load = (data) => {
    setFooter({ ...data, columns: data.columns.map((c) => withKey({ ...c, links: c.links.map((l) => withKey({ ...l, other: !isPage(l.url) })) })) });
    setChanged(false);
    setChecked(false);
  };

  useEffect(() => { getFooter().then(load).catch(() => toast.error('Failed to load the footer')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!changed) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);

  if (!footer) return <LoadingSpinner />;

  const update = (part) => { setFooter({ ...footer, ...part }); setChanged(true); };
  const setColumns = (columns) => update({ columns });
  const setColumn = (i, part) => setColumns(footer.columns.map((c, j) => (j === i ? { ...c, ...part } : c)));
  const setLink = (i, k, part) => setColumn(i, { links: footer.columns[i].links.map((l, j) => (j === k ? { ...l, ...part } : l)) });

  const save = async (e) => {
    e.preventDefault();
    setChecked(true);
    if (footer.columns.some((c) => !c.title.trim() || c.links.some((l) => !l.label.trim() || badUrl(l.url)))) {
      toast.error('Some fields are missing or wrong. They are marked in red.');
      return;
    }
    setSaving(true);
    try {
      load(await saveFooter({
        about: footer.about, bottom: footer.bottom,
        columns: footer.columns.map((c) => ({ title: c.title, links: c.links.map(({ label, url }) => ({ label, url })) })),
      }));
      toast.success('Footer saved. The website shows it now.');
    } catch (err) {
      if (err.response?.status !== 403) toast.error(err.response?.status === 400 ? 'The server refused a field. Check the links.' : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const arrows = (list, i, set) => (
    <>
      <button type="button" className="action-btn edit" title="Move up" disabled={i === 0} onClick={() => set(move(list, i, -1))}><FaArrowUp /></button>
      <button type="button" className="action-btn edit" title="Move down" disabled={i === list.length - 1} onClick={() => set(move(list, i, 1))}><FaArrowDown /></button>
    </>
  );

  return (
    <div className="animate-fade-in">
      <form onSubmit={save} noValidate>
        <div className="page-header">
          <div>
            <h1 className="page-title">Website footer</h1>
            <p className="page-subtitle">The bottom of every page of the customer website{changed && ' · not saved yet'}</p>
          </div>
          <div className="header-actions">
            <button type="submit" className="btn btn-primary" disabled={saving || !changed}><FaSave /> {saving ? 'Saving...' : 'Save footer'}</button>
          </div>
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Texts</h3>
          <div className="form-group" style={{ marginBottom: 14 }}>
            <label htmlFor="footer-about">Under the logo</label>
            <input id="footer-about" type="text" maxLength={300} value={footer.about} onChange={(e) => update({ about: e.target.value })} />
          </div>
          <div className="form-group">
            <label htmlFor="footer-bottom">Last line</label>
            <input id="footer-bottom" type="text" maxLength={200} value={footer.bottom} onChange={(e) => update({ bottom: e.target.value })} />
            <small>The website puts "© {new Date().getFullYear()} CAR HUB." in front of it.</small>
          </div>
        </div>

        <div className="form-section">
          <h3 className="form-section-title">Link columns</h3>
          <div className="footer-columns">
            {footer.columns.map((c, i) => (
              <div className="footer-column" key={c.key}>
                <div className="footer-column-head">
                  <div className="footer-link-fields form-group">
                    <input type="text" maxLength={60} placeholder="Column title" aria-label="Column title" value={c.title}
                           className={checked && !c.title.trim() ? 'error' : ''} onChange={(e) => setColumn(i, { title: e.target.value })} />
                  </div>
                  <div className="action-btns">
                    {arrows(footer.columns, i, setColumns)}
                    <button type="button" className="action-btn delete" title="Delete column"
                            onClick={() => (!c.links.length || window.confirm(`Delete the column "${c.title}" with its links?`)) && setColumns(footer.columns.filter((_, j) => j !== i))}><FaTrash /></button>
                  </div>
                </div>
                {c.links.map((l, k) => (
                  <div className="footer-link-row" key={l.key}>
                    <div className="footer-link-fields form-group">
                      <input type="text" maxLength={60} placeholder="Text of the link" aria-label="Text of the link" value={l.label}
                             className={checked && !l.label.trim() ? 'error' : ''} onChange={(e) => setLink(i, k, { label: e.target.value })} />
                      <select aria-label="Goes to" value={l.other ? 'other' : l.url}
                              onChange={(e) => {
                                const other = e.target.value === 'other';
                                const page = PAGES.find(([p]) => p === e.target.value);
                                setLink(i, k, { other, url: other ? '' : e.target.value, label: l.label || (page ? page[1].replace(/ \(.*/, '') : '') });
                              }}>
                        {PAGES.map(([p, label]) => <option key={p} value={p}>{label}</option>)}
                        <option value="other">Another address...</option>
                      </select>
                      {l.other && (
                        <>
                          <input type="text" maxLength={300} placeholder="https://facebook.com/your-page" aria-label="Address" value={l.url}
                                 className={checked && badUrl(l.url) ? 'error' : ''} onChange={(e) => setLink(i, k, { url: e.target.value.trim() })} />
                          {checked && badUrl(l.url) && <span className="error-message">Start with https://, mailto: or tel:</span>}
                        </>
                      )}
                    </div>
                    <div className="action-btns">
                      {arrows(c.links, k, (links) => setColumn(i, { links }))}
                      <button type="button" className="action-btn delete" title="Delete link" onClick={() => setColumn(i, { links: c.links.filter((_, j) => j !== k) })}><FaTrash /></button>
                    </div>
                  </div>
                ))}
                {c.links.length < MAX_LINKS && (
                  <button type="button" className="btn btn-secondary" onClick={() => setColumn(i, { links: [...c.links, withKey({ label: '', url: '/', other: false })] })}><FaPlus /> Add link</button>
                )}
              </div>
            ))}
          </div>
          {footer.columns.length < MAX_COLUMNS && (
            <button type="button" className="btn btn-secondary" style={{ marginTop: 16 }}
                    onClick={() => setColumns([...footer.columns, withKey({ title: '', links: [] })])}><FaPlus /> Add column</button>
          )}
        </div>
      </form>
    </div>
  );
};

export default FooterEditor;
