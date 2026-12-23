.PHONY: all help

all: dist/gratility.js dist/gratility.css bin/cmdline.js bin/gratility-lib.js

help: doc/help.md
	awk -i inplace -v help="$$(cmark --unsafe $<)" '/<!--HELP-->/{print;print help;x=1;next}/<!--PLEH-->/{x=0}!x' dist/*.html

dist/gratility.js: $(wildcard src/*.ts src/*/*.ts)
	npx esbuild src/main.ts --bundle --target=es2019 --outfile=dist/gratility.js --minify --sourcemap

dist/gratility.css: src/gratility.scss
	sassc $< $@

# TODO the --externals here are pretty sad, there's absolutely no reason the thing
# shouldn't be able to be self contained, maybe fix it
# https://github.com/evanw/esbuild/issues/1311
bin/cmdline.js: $(wildcard src/*.ts src/*/*.ts)
	npx esbuild src/cmdline.ts --bundle --platform=node --outfile=bin/cmdline.js --minify --external:jsdom --external:canvas

bin/gratility-lib.js: $(wildcard src/*.ts src/*/*.ts)
	npx esbuild src/lib.ts --bundle --target=es2019 --outfile=bin/gratility-lib.js --minify --global-name=Gratility
