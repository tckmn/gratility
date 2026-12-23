# gratility

gratility is an extremely high-powered and modular tool
for creating grid-based drawings.

The brief pitch for what distinguishes gratility
from similar software:

* There is a huge collection of customizable tools
  **natively designed for rapid grid-based drawing**.

* Instead of clicking the mouse to draw,
  **each tool is bound to a keystroke**,
  which you hold while moving the mouse.
  Rapidly switching between many different tools
  is therefore dramatically easier.

* Tool keybinds are highly customizable
  by way of a **hierarchical set of "toolboxes"**,
  facilitating both short-term temporary bindings
  and long-term switching between different usecases.

* The **"stamp" feature**
  (inspired by Factorio blueprints)
  makes it very easy to copy/paste repeatedly
  and manipulate copied sets of tiles.

* Almost everything is **as generic and composable as possible**.
  For example,
  you can bind a key to set a different key to a particular tool;
  there are "metatools" that combine, modify, or otherwise manipulate tools as first-class abstract objects;
  the "Func" tool runs user-provided JavaScript code on a selection;
  and you can place a "subgrid" into a cell that contains an entire gratility drawing
  (nested arbitrarily deeply, of course).

Both **offline editing** and **live gdocs-style collaboration** are supported.
You can also use gratility as a library
and embed interactive grids into other webpages.

100% of gratility's [source code](https://github.com/tckmn/gratility/) was written by humans.

## basic usage

You will probably be overwhelmed by the sheer quantity of "stuff" available
upon first seeing gratility.
The goal of this section is to give you any idea how to do anything.

Here are some basic operations you can perform
with the default keybindings,
which are visible at the top of the sidebar on the left.
You can try them out in this small embedded gratility instance,
or you can <a href='help.html' target='_blank'>open this help page in a new tab</a>
if you'd prefer to follow along in the real app.

TODO embedded gratility

* Hold either the middle mouse button or the spacebar to move around.

* Use the scroll wheel to zoom in and out.

* Press and hold the <span class='pic key'>s</span> key, then move your mouse around, to fill cells of the grid black.

    * If the cell under your mouse when you press <span class='pic key'>s</span> is already filled, you will instead start erasing filled cells.

    * Simply tapping <span class='pic key'>s</span> will toggle the filled-ness of the cell under your mouse.

* Press and hold the <span class='pic key'>r</span> key, then move your mouse around, to draw lines between centers of cells.

    * Again, if the first line you drag is already present, you will start erasing lines.

It may feel odd at first that tools are controlled with the keyboard and mouse in tandem,
instead of by clicking the mouse.
However, I find this much more pleasant
when rapidly working with many different tools,
as it greatly reduces the number of necessary inputs
(compared to needing an extra input every time you switch tools --
or, worse, needing to click once per shaded cell!).
Of course,
if you prefer keys to switch tools
and the mouse button to always be the input method,
[you can configure that too](#).

## intermediate usage

You will probably want more than the default set of tools.
Most of the left sidebar displays your **toolboxbox**.
A toolboxbox is a set of **toolboxes**.
A toolbox is a set of **tools**.
Makes sense, huh?

To interact with any of these things,
just click on whatever you want to change.
There's a lot of options,
but most of them should be pretty self-explanatory.

A few things deserve some special attention:

* The "add tool" menu is somewhat complicated.
  (TODO: explanation, image)

  It should be clear what most tools do from the names,
  but you may want to refer to [the full manual](#)
  for individual descriptions
  (particularly the metatools).

* Keybindings must be unique within toolboxes,
  but you can bind the same key in multiple toolboxes.
  The tool that key activates will be the one in the *lowest* toolbox.
  So,
  it generally makes sense to put order your toolboxes
  from most generic to most specialized.
  This way,
  when the specialized toolboxes are enabled,
  they can override your "default" keybindings.

* You can quickly toggle toolboxes between enabled and disabled
  by clicking on them with the middle mouse button.

Currently,
the easiest way to reorder tools or toolboxes
is by manually editing the text under "import/export".
(There will be a better way someday.)

TODO: explain stamps somewhere

## advanced usage

TODO

# full manual
