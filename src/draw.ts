// TODO obviously this is really ugly but it will probably stay lol
let doc: HTMLDocument;
export function initialize(document: HTMLDocument) { doc = document; }

const svgNS = 'http://www.w3.org/2000/svg';

export function draw(parent: Element | undefined, tagname: string, attrs: object = {}): SVGElement {
    const elt = doc.createElementNS(svgNS, tagname);
    for (let [k, v] of Object.entries(attrs)) {
        if (k === 'children') {
            for (let child of v) elt.appendChild(child);
        } else if (k === 'textContent') {
            elt.textContent = v;
        } else {
            elt.setAttribute(k === 'viewBox' ? k : k.replace(/[A-Z]/g, m => '-'+m.toLowerCase()), v);
        }
    }
    if (parent !== undefined) parent.appendChild(elt);
    return elt;
}

export function poly(parent: Element | undefined, sides: number, star: boolean, attrs: object = {}): SVGElement {
    if (star) sides *= 2;
    const angleOffset = star || sides % 2 ? 0.25 : 1/sides/2;
    const yOffset = sides % 2 ? (1+Math.sin((Math.floor(sides/2)/sides+angleOffset)*2*Math.PI))/2 : 0;
    return draw(parent, 'path', {
        d: 'M' + Array.from({length: sides}, (_,n) => (
            (star&&n%2===1?0.5:1)*Math.cos((n/sides+angleOffset)*2*Math.PI) + ' ' +
                (yOffset-(star&&n%2===1?0.5:1)*Math.sin((n/sides+angleOffset)*2*Math.PI))
        )).join('L') + 'Z',
        ...attrs
    });
}

export function fliparrow(rot: number): SVGElement {
    return draw(undefined, 'svg', {
        viewBox: '-10 -10 20 20',
        width: '1rem', height: '1rem',
        class: 'selicon',
        children: [draw(undefined, 'use', {
            transform: `rotate(${rot})`,
            href: '#fliparrow'
        })]
    });
}
