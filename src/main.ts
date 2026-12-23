import * as Dispatch from './dispatch.js';
import * as Draw from './draw.js';
import * as Gratility from './gratility.js';

window.addEventListener('load', () => {

    Draw.initialize(document);
    const svg = document.getElementById('grid') as unknown as SVGElement;
    const backend = new Gratility.Backend(svg);

    backend.data.connect(document.getElementById('filecont')!, document.getElementById('server')!);

    const frontend = new Gratility.Frontend(backend,
        document.getElementById('toolbox') ?? undefined,
        localStorage.toolbox,
        Array.from(document.getElementsByClassName('menuaction')) as Array<HTMLElement>,
        Array.from(document.getElementById('menupopups')!.children) as Array<HTMLElement>,
        Array.from(document.getElementsByClassName('menustate')) as Array<HTMLElement>);

    new Dispatch.Dispatch(frontend, backend, svg, document.body);

    // TODO better
    backend.image.grid(-500, 500, -500, 500);

    window.addEventListener('beforeunload', e => {
        if (backend.data.file?.unsavedChanges()) {
            e.preventDefault();
            e.returnValue = true;
        }
    });

    document.getElementById('toolbar')?.addEventListener('wheel', e => e.stopPropagation());

    const autohelp = document.getElementById('autohelp')!;
    if (localStorage.getItem('autohelp') === 'off') {
        autohelp.remove();
    } else {
        const btn = autohelp.querySelector('button')!;
        btn.addEventListener('click', () => {
            localStorage.setItem('autohelp', 'off');
            btn.textContent = 'hooray!';
        });
        frontend.menu.open('help');
    }

});
