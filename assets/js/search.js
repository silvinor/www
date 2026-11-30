// Site search, used by the search modal and by the /search/ page.
// The navbar search form (#search_form, in _includes/custom-navbar-right.html)
// gives the Fuse URL and the search.json URL in its data-fuse and data-index attributes.

const siteSearch = (function () {
  let fuse = null;
  let loading = null;

  // Fuse and search.json load on the first call only
  function load() {
    if (!loading) {
      const urls = document.getElementById('search_form').dataset;
      loading = Promise.all([
        import(urls.fuse),
        fetch(urls.index).then(r => r.json())
      ]).then(([mod, data]) => {
        fuse = new mod.default(data, {
          keys: [{ name: 'title', weight: 2 }, 'content'],
          ignoreLocation: true,
          threshold: 0.3
        });
      });
      loading.catch(() => { loading = null; });  // try again on the next call
    }
    return loading;
  }

  // Append text to el, with each word that starts with a search word in a <mark>
  function highlight(el, text, re) {
    text.split(re).forEach((part, i) => {
      if (i % 2) {
        const mark = document.createElement('mark');
        mark.textContent = part;
        el.append(mark);
      } else {
        el.append(part);
      }
    });
  }

  // About 160 characters of content, starting a little before the first match
  function snippet(content, re) {
    const at = content.search(re);
    let start = at > 60 ? content.indexOf(' ', at - 60) + 1 : 0;
    const end = start + 160;
    return (start ? '...' : '') + content.slice(start, end) + (end < content.length ? '...' : '');
  }

  // Media object: https://getbootstrap.com/docs/5.1/utilities/flex/#media-object
  function resultItem(item, re) {
    let img;
    if (item.image) {
      img = document.createElement('img');
      img.src = item.image;
      img.alt = '';
      img.className = 'rounded object-fit-cover';
    } else {
      img = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      img.setAttribute('class', 'rounded bg-body-tertiary');
      img.setAttribute('aria-hidden', 'true');
    }
    img.setAttribute('width', 64);
    img.setAttribute('height', 64);

    const media = document.createElement('a');
    media.className = 'flex-shrink-0';
    media.href = item.url;
    media.tabIndex = -1;  // the title link is enough for keyboard and screen reader users
    media.setAttribute('aria-hidden', 'true');
    media.append(img);

    const link = document.createElement('a');
    link.href = item.url;
    highlight(link, item.title, re);
    const title = document.createElement('h5');
    title.className = 'mt-0 mb-1';
    title.append(link);
    const text = document.createElement('p');
    text.className = 'mb-0 small text-body-secondary';
    highlight(text, snippet(item.content, re), re);
    const body = document.createElement('div');
    body.className = 'flex-grow-1 ms-3';
    body.append(title, text);

    const li = document.createElement('li');
    li.className = 'd-flex mb-4';
    li.append(media, body);
    return li;
  }

  // Put the results for q in list. Returns the number of results, or null if Fuse is not loaded yet.
  function show(q, list) {
    if (!fuse) return null;
    const words = q.split(/\s+/).map(w => w.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&'));
    const re = new RegExp('\\b((?:' + words.join('|') + ')\\w*)', 'gi');
    const hits = fuse.search(q);
    list.replaceChildren(...hits.map(h => resultItem(h.item, re)));
    return hits.length;
  }

  return { load, show };
})();

// Search modal: opens when the navbar search field (#search_input) is clicked.
// The modal is built on the first click, so pages carry no modal markup.
(function () {
  const trigger = document.getElementById('search_input');
  if (!trigger || !window.bootstrap) return;

  let modal = null;
  let input, status, results;

  function render() {
    const q = input.value.trim();
    status.hidden = false;
    if (!q) {
      results.replaceChildren();
      status.textContent = 'Start typing to search...';
      return;
    }
    const n = siteSearch.show(q, results);
    if (n === null) { status.textContent = 'Loading...'; return; }
    status.textContent = 'No results for "' + q + '"';
    status.hidden = n > 0;
  }

  function create() {
    const el = document.createElement('div');
    el.className = 'modal fade';
    el.id = 'search_modal';
    el.tabIndex = -1;
    el.setAttribute('aria-label', 'Search');
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `
      <div class="modal-dialog modal-lg modal-dialog-scrollable">
        <div class="modal-content rounded-4">
          <div class="modal-header">
            <form class="flex-grow-1 me-3" role="search" method="get">
              <div class="position-relative">
                <i class="fas fa-search position-absolute top-50 start-0 translate-middle-y ms-3 text-body-secondary pe-none"></i>
                <input id="search_modal_input" class="form-control form-control-lg" style="padding-left: 2.75rem" type="search" name="q" required placeholder="Search..." aria-label="Search" autocomplete="off">
              </div>
            </form>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div class="modal-body">
            <p id="search_modal_status" class="text-center text-body-secondary my-4"></p>
            <ul id="search_modal_results" class="list-unstyled mb-0"></ul>
          </div>
        </div>
      </div>`;
    el.querySelector('form').action = document.getElementById('search_form').action;
    document.body.append(el);

    input = el.querySelector('#search_modal_input');
    status = el.querySelector('#search_modal_status');
    results = el.querySelector('#search_modal_results');

    el.addEventListener('show.bs.modal', function () {
      render();
      siteSearch.load().then(render, function (err) {
        status.hidden = false;
        status.textContent = 'Search is not available right now.';
        console.error(err);
      });
    });
    el.addEventListener('shown.bs.modal', function () { input.focus(); });
    input.addEventListener('input', render);
    modal = new bootstrap.Modal(el);
  }

  trigger.addEventListener('click', function (e) {
    e.preventDefault();
    trigger.blur();
    if (!modal) create();
    input.value = trigger.value;
    modal.show();
  });
})();
