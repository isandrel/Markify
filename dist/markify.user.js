// ==UserScript==
// @name         Markify
// @namespace    https://github.com/isandrel/Markify
// @version      0.0.8
// @author       isandrel
// @description  Convert web pages to Obsidian-formatted Markdown with YAML frontmatter
// @license      AGPL-3.0-or-later
// @icon         https://cdn.jsdelivr.net/npm/@tabler/icons@latest/icons/download.svg
// @homepageURL  https://github.com/isandrel/Markify
// @supportURL   https://github.com/isandrel/Markify/issues
// @downloadURL  https://github.com/isandrel/Markify/raw/main/dist/markify.user.js
// @updateURL    https://github.com/isandrel/Markify/raw/main/dist/markify.user.js
// @match        https://bbs.kafan.cn/*
// @match        https://hostloc.com/*
// @match        https://instant.1point3acres.com/thread/*
// @match        https://linux.do/*
// @match        https://old.reddit.com/*
// @match        https://v2ex.com/*
// @match        https://www.1point3acres.com/bbs/thread-*
// @match        https://www.1point3acres.com/home/*
// @match        https://www.reddit.com/*
// @match        https://www.right.com.cn/forum/*
// @match        https://www.uscardforum.com/*
// @match        https://www.v2ex.com/*
// @connect      api.1point3acres.com
// @connect      self
// @connect      trpc.1point3acres.com
// @connect      www.reddit.com
// @connect      www.v2ex.com
// @grant        GM.deleteValue
// @grant        GM.getValue
// @grant        GM.listValues
// @grant        GM.notification
// @grant        GM.openInTab
// @grant        GM.registerMenuCommand
// @grant        GM.setClipboard
// @grant        GM.setValue
// @grant        GM.xmlHttpRequest
// @grant        unsafeWindow
// ==/UserScript==

(function() {
	"use strict";
	var __defProp = Object.defineProperty;
	var __esmMin = (fn, res, err) => () => {
		if (err) throw err[0];
		try {
			return fn && (res = fn(fn = 0)), res;
		} catch (e) {
			throw err = [e], e;
		}
	};
	var __exportAll = (all, flags) => {
		let target = Object.setPrototypeOf({}, null);
		for (var name in all) __defProp(target, name, {
			get: all[name],
			enumerable: true
		});
		if (!(flags & 1)) __defProp(target, Symbol.toStringTag, { value: "Module" });
		return flags & 2 ? target : Object.preventExtensions(target);
	};
	function extend$1(destination) {
		for (var i = 1; i < arguments.length; i++) {
			var source = arguments[i];
			for (var key in source) if (Object.prototype.hasOwnProperty.call(source, key)) destination[key] = source[key];
		}
		return destination;
	}
	function repeat(character, count) {
		return Array(count + 1).join(character);
	}
	function trimLeadingNewlines(string) {
		return string.replace(/^\n*/, "");
	}
	function trimTrailingNewlines(string) {
		var indexEnd = string.length;
		while (indexEnd > 0 && string[indexEnd - 1] === "\n") indexEnd--;
		return string.substring(0, indexEnd);
	}
	function trimNewlines(string) {
		return trimTrailingNewlines(trimLeadingNewlines(string));
	}
	var blockElements = [
		"ADDRESS",
		"ARTICLE",
		"ASIDE",
		"AUDIO",
		"BLOCKQUOTE",
		"BODY",
		"CANVAS",
		"CENTER",
		"DD",
		"DIR",
		"DIV",
		"DL",
		"DT",
		"FIELDSET",
		"FIGCAPTION",
		"FIGURE",
		"FOOTER",
		"FORM",
		"FRAMESET",
		"H1",
		"H2",
		"H3",
		"H4",
		"H5",
		"H6",
		"HEADER",
		"HGROUP",
		"HR",
		"HTML",
		"ISINDEX",
		"LI",
		"MAIN",
		"MENU",
		"NAV",
		"NOFRAMES",
		"NOSCRIPT",
		"OL",
		"OUTPUT",
		"P",
		"PRE",
		"SECTION",
		"TABLE",
		"TBODY",
		"TD",
		"TFOOT",
		"TH",
		"THEAD",
		"TR",
		"UL"
	];
	function isBlock(node) {
		return is(node, blockElements);
	}
	var voidElements = [
		"AREA",
		"BASE",
		"BR",
		"COL",
		"COMMAND",
		"EMBED",
		"HR",
		"IMG",
		"INPUT",
		"KEYGEN",
		"LINK",
		"META",
		"PARAM",
		"SOURCE",
		"TRACK",
		"WBR"
	];
	function isVoid(node) {
		return is(node, voidElements);
	}
	function hasVoid(node) {
		return has(node, voidElements);
	}
	var meaningfulWhenBlankElements = [
		"A",
		"TABLE",
		"THEAD",
		"TBODY",
		"TFOOT",
		"TH",
		"TD",
		"IFRAME",
		"SCRIPT",
		"AUDIO",
		"VIDEO"
	];
	function isMeaningfulWhenBlank(node) {
		return is(node, meaningfulWhenBlankElements);
	}
	function hasMeaningfulWhenBlank(node) {
		return has(node, meaningfulWhenBlankElements);
	}
	function is(node, tagNames) {
		return tagNames.indexOf(node.nodeName) >= 0;
	}
	function has(node, tagNames) {
		return node.getElementsByTagName && tagNames.some(function(tagName) {
			return node.getElementsByTagName(tagName).length;
		});
	}
	var markdownEscapes = [
		[/\\/g, "\\\\"],
		[/\*/g, "\\*"],
		[/^-/g, "\\-"],
		[/^\+ /g, "\\+ "],
		[/^(=+)/g, "\\$1"],
		[/^(#{1,6}) /g, "\\$1 "],
		[/`/g, "\\`"],
		[/^~~~/g, "\\~~~"],
		[/\[/g, "\\["],
		[/\]/g, "\\]"],
		[/^>/g, "\\>"],
		[/_/g, "\\_"],
		[/^(\d+)\. /g, "$1\\. "]
	];
	function escapeMarkdown(string) {
		return markdownEscapes.reduce(function(accumulator, escape) {
			return accumulator.replace(escape[0], escape[1]);
		}, string);
	}
	var rules = {};
	rules.paragraph = {
		filter: "p",
		replacement: function(content) {
			return "\n\n" + content + "\n\n";
		}
	};
	rules.lineBreak = {
		filter: "br",
		replacement: function(content, node, options) {
			return options.br + "\n";
		}
	};
	rules.heading = {
		filter: [
			"h1",
			"h2",
			"h3",
			"h4",
			"h5",
			"h6"
		],
		replacement: function(content, node, options) {
			var hLevel = Number(node.nodeName.charAt(1));
			if (options.headingStyle === "setext" && hLevel < 3) {
				var underline = repeat(hLevel === 1 ? "=" : "-", content.length);
				return "\n\n" + content + "\n" + underline + "\n\n";
			} else return "\n\n" + repeat("#", hLevel) + " " + content + "\n\n";
		}
	};
	rules.blockquote = {
		filter: "blockquote",
		replacement: function(content) {
			content = trimNewlines(content).replace(/^/gm, "> ");
			return "\n\n" + content + "\n\n";
		}
	};
	rules.list = {
		filter: ["ul", "ol"],
		replacement: function(content, node) {
			var parent = node.parentNode;
			if (parent.nodeName === "LI" && parent.lastElementChild === node) return "\n" + content;
			else return "\n\n" + content + "\n\n";
		}
	};
	rules.listItem = {
		filter: "li",
		replacement: function(content, node, options) {
			var prefix = options.bulletListMarker + "   ";
			var parent = node.parentNode;
			if (parent.nodeName === "OL") {
				var start = parent.getAttribute("start");
				var index = Array.prototype.indexOf.call(parent.children, node);
				prefix = (start ? Number(start) + index : index + 1) + ".  ";
			}
			var isParagraph = /\n$/.test(content);
			content = trimNewlines(content) + (isParagraph ? "\n" : "");
			content = content.replace(/\n/gm, "\n" + " ".repeat(prefix.length));
			return prefix + content + (node.nextSibling ? "\n" : "");
		}
	};
	rules.indentedCodeBlock = {
		filter: function(node, options) {
			return options.codeBlockStyle === "indented" && node.nodeName === "PRE" && node.firstChild && node.firstChild.nodeName === "CODE";
		},
		replacement: function(content, node, options) {
			return "\n\n    " + node.firstChild.textContent.replace(/\n/g, "\n    ") + "\n\n";
		}
	};
	rules.fencedCodeBlock = {
		filter: function(node, options) {
			return options.codeBlockStyle === "fenced" && node.nodeName === "PRE" && node.firstChild && node.firstChild.nodeName === "CODE";
		},
		replacement: function(content, node, options) {
			var language = ((node.firstChild.getAttribute("class") || "").match(/language-(\S+)/) || [null, ""])[1];
			var code = node.firstChild.textContent;
			var fenceChar = options.fence.charAt(0);
			var fenceSize = 3;
			var fenceInCodeRegex = new RegExp("^" + fenceChar + "{3,}", "gm");
			var match;
			while (match = fenceInCodeRegex.exec(code)) if (match[0].length >= fenceSize) fenceSize = match[0].length + 1;
			var fence = repeat(fenceChar, fenceSize);
			return "\n\n" + fence + language + "\n" + code.replace(/\n$/, "") + "\n" + fence + "\n\n";
		}
	};
	rules.horizontalRule = {
		filter: "hr",
		replacement: function(content, node, options) {
			return "\n\n" + options.hr + "\n\n";
		}
	};
	rules.inlineLink = {
		filter: function(node, options) {
			return options.linkStyle === "inlined" && node.nodeName === "A" && node.getAttribute("href");
		},
		replacement: function(content, node) {
			var href = escapeLinkDestination(node.getAttribute("href"));
			var title = escapeLinkTitle(cleanAttribute(node.getAttribute("title")));
			var titlePart = title ? " \"" + title + "\"" : "";
			return "[" + content + "](" + href + titlePart + ")";
		}
	};
	rules.referenceLink = {
		filter: function(node, options) {
			return options.linkStyle === "referenced" && node.nodeName === "A" && node.getAttribute("href");
		},
		replacement: function(content, node, options) {
			var href = escapeLinkDestination(node.getAttribute("href"));
			var title = cleanAttribute(node.getAttribute("title"));
			if (title) title = " \"" + escapeLinkTitle(title) + "\"";
			var replacement;
			var reference;
			switch (options.linkReferenceStyle) {
				case "collapsed":
					replacement = "[" + content + "][]";
					reference = "[" + content + "]: " + href + title;
					break;
				case "shortcut":
					replacement = "[" + content + "]";
					reference = "[" + content + "]: " + href + title;
					break;
				default:
					var id = this.references.length + 1;
					replacement = "[" + content + "][" + id + "]";
					reference = "[" + id + "]: " + href + title;
			}
			this.references.push(reference);
			return replacement;
		},
		references: [],
		append: function(options) {
			var references = "";
			if (this.references.length) {
				references = "\n\n" + this.references.join("\n") + "\n\n";
				this.references = [];
			}
			return references;
		}
	};
	rules.emphasis = {
		filter: ["em", "i"],
		replacement: function(content, node, options) {
			if (!content.trim()) return "";
			return options.emDelimiter + content + options.emDelimiter;
		}
	};
	rules.strong = {
		filter: ["strong", "b"],
		replacement: function(content, node, options) {
			if (!content.trim()) return "";
			return options.strongDelimiter + content + options.strongDelimiter;
		}
	};
	rules.code = {
		filter: function(node) {
			var hasSiblings = node.previousSibling || node.nextSibling;
			var isCodeBlock = node.parentNode.nodeName === "PRE" && !hasSiblings;
			return node.nodeName === "CODE" && !isCodeBlock;
		},
		replacement: function(content) {
			if (!content) return "";
			content = content.replace(/\r?\n|\r/g, " ");
			var extraSpace = /^`|^ .*?[^ ].* $|`$/.test(content) ? " " : "";
			var delimiter = "`";
			var matches = content.match(/`+/gm) || [];
			while (matches.indexOf(delimiter) !== -1) delimiter = delimiter + "`";
			return delimiter + extraSpace + content + extraSpace + delimiter;
		}
	};
	rules.image = {
		filter: "img",
		replacement: function(content, node) {
			var alt = escapeMarkdown(cleanAttribute(node.getAttribute("alt")));
			var src = escapeLinkDestination(node.getAttribute("src") || "");
			var title = cleanAttribute(node.getAttribute("title"));
			var titlePart = title ? " \"" + escapeLinkTitle(title) + "\"" : "";
			return src ? "![" + alt + "](" + src + titlePart + ")" : "";
		}
	};
	function cleanAttribute(attribute) {
		return attribute ? attribute.replace(/(\n+\s*)+/g, "\n") : "";
	}
	function escapeLinkDestination(destination) {
		var escaped = destination.replace(/([<>()])/g, "\\$1");
		return escaped.indexOf(" ") >= 0 ? "<" + escaped + ">" : escaped;
	}
	function escapeLinkTitle(title) {
		return title.replace(/"/g, "\\\"");
	}
	function Rules(options) {
		this.options = options;
		this._keep = [];
		this._remove = [];
		this.blankRule = { replacement: options.blankReplacement };
		this.keepReplacement = options.keepReplacement;
		this.defaultRule = { replacement: options.defaultReplacement };
		this.array = [];
		for (var key in options.rules) this.array.push(options.rules[key]);
	}
	Rules.prototype = {
		add: function(key, rule) {
			this.array.unshift(rule);
		},
		keep: function(filter) {
			this._keep.unshift({
				filter,
				replacement: this.keepReplacement
			});
		},
		remove: function(filter) {
			this._remove.unshift({
				filter,
				replacement: function() {
					return "";
				}
			});
		},
		forNode: function(node) {
			if (node.isBlank) return this.blankRule;
			var rule;
			if (rule = findRule(this.array, node, this.options)) return rule;
			if (rule = findRule(this._keep, node, this.options)) return rule;
			if (rule = findRule(this._remove, node, this.options)) return rule;
			return this.defaultRule;
		},
		forEach: function(fn) {
			for (var i = 0; i < this.array.length; i++) fn(this.array[i], i);
		}
	};
	function findRule(rules, node, options) {
		for (var i = 0; i < rules.length; i++) {
			var rule = rules[i];
			if (filterValue(rule, node, options)) return rule;
		}
	}
	function filterValue(rule, node, options) {
		var filter = rule.filter;
		if (typeof filter === "string") {
			if (filter === node.nodeName.toLowerCase()) return true;
		} else if (Array.isArray(filter)) {
			if (filter.indexOf(node.nodeName.toLowerCase()) > -1) return true;
		} else if (typeof filter === "function") {
			if (filter.call(rule, node, options)) return true;
		} else throw new TypeError("`filter` needs to be a string, array, or function");
	}
	function collapseWhitespace(options) {
		var element = options.element;
		var isBlock = options.isBlock;
		var isVoid = options.isVoid;
		var isPre = options.isPre || function(node) {
			return node.nodeName === "PRE";
		};
		if (!element.firstChild || isPre(element)) return;
		var prevText = null;
		var keepLeadingWs = false;
		var prev = null;
		var node = next(prev, element, isPre);
		while (node !== element) {
			if (node.nodeType === 3 || node.nodeType === 4) {
				var text = node.data.replace(/[ \r\n\t]+/g, " ");
				if ((!prevText || / $/.test(prevText.data)) && !keepLeadingWs && text[0] === " ") text = text.substr(1);
				if (!text) {
					node = remove(node);
					continue;
				}
				node.data = text;
				prevText = node;
			} else if (node.nodeType === 1) {
				if (isBlock(node) || node.nodeName === "BR") {
					if (prevText) prevText.data = prevText.data.replace(/ $/, "");
					prevText = null;
					keepLeadingWs = false;
				} else if (isVoid(node) || isPre(node)) {
					prevText = null;
					keepLeadingWs = true;
				} else if (prevText) keepLeadingWs = false;
			} else {
				node = remove(node);
				continue;
			}
			var nextNode = next(prev, node, isPre);
			prev = node;
			node = nextNode;
		}
		if (prevText) {
			prevText.data = prevText.data.replace(/ $/, "");
			if (!prevText.data) remove(prevText);
		}
	}
	function remove(node) {
		var next = node.nextSibling || node.parentNode;
		node.parentNode.removeChild(node);
		return next;
	}
	function next(prev, current, isPre) {
		if (prev && prev.parentNode === current || isPre(current)) return current.nextSibling || current.parentNode;
		return current.firstChild || current.nextSibling || current.parentNode;
	}
	var root = typeof window !== "undefined" ? window : {};
	function canParseHTMLNatively() {
		var Parser = root.DOMParser;
		var canParse = false;
		try {
			if (new Parser().parseFromString("", "text/html")) canParse = true;
		} catch (e) {}
		return canParse;
	}
	function createHTMLParser() {
		var Parser = function() {};
		if (shouldUseActiveX()) Parser.prototype.parseFromString = function(string) {
			var doc = new window.ActiveXObject("htmlfile");
			doc.designMode = "on";
			doc.open();
			doc.write(string);
			doc.close();
			return doc;
		};
		else Parser.prototype.parseFromString = function(string) {
			var doc = document.implementation.createHTMLDocument("");
			doc.open();
			doc.write(string);
			doc.close();
			return doc;
		};
		return Parser;
	}
	function shouldUseActiveX() {
		var useActiveX = false;
		try {
			document.implementation.createHTMLDocument("").open();
		} catch (e) {
			if (root.ActiveXObject) useActiveX = true;
		}
		return useActiveX;
	}
	var HTMLParser = canParseHTMLNatively() ? root.DOMParser : createHTMLParser();
	function RootNode(input, options) {
		var root;
		if (typeof input === "string") root = htmlParser().parseFromString("<x-turndown id=\"turndown-root\">" + input + "</x-turndown>", "text/html").getElementById("turndown-root");
		else root = input.cloneNode(true);
		collapseWhitespace({
			element: root,
			isBlock,
			isVoid,
			isPre: options.preformattedCode ? isPreOrCode : null
		});
		return root;
	}
	var _htmlParser;
	function htmlParser() {
		_htmlParser = _htmlParser || new HTMLParser();
		return _htmlParser;
	}
	function isPreOrCode(node) {
		return node.nodeName === "PRE" || node.nodeName === "CODE";
	}
	function Node(node, options) {
		node.isBlock = isBlock(node);
		node.isCode = node.nodeName === "CODE" || node.parentNode.isCode;
		node.isBlank = isBlank$1(node);
		node.flankingWhitespace = flankingWhitespace(node, options);
		return node;
	}
	function isBlank$1(node) {
		return !isVoid(node) && !isMeaningfulWhenBlank(node) && /^\s*$/i.test(node.textContent) && !hasVoid(node) && !hasMeaningfulWhenBlank(node);
	}
	function flankingWhitespace(node, options) {
		if (node.isBlock || options.preformattedCode && node.isCode) return {
			leading: "",
			trailing: ""
		};
		var edges = edgeWhitespace(node.textContent);
		if (edges.leadingAscii && isFlankedByWhitespace("left", node, options)) edges.leading = edges.leadingNonAscii;
		if (edges.trailingAscii && isFlankedByWhitespace("right", node, options)) edges.trailing = edges.trailingNonAscii;
		return {
			leading: edges.leading,
			trailing: edges.trailing
		};
	}
	function edgeWhitespace(string) {
		var m = string.match(/^(([ \t\r\n]*)(\s*))(?:(?=\S)[\s\S]*\S)?((\s*?)([ \t\r\n]*))$/);
		return {
			leading: m[1],
			leadingAscii: m[2],
			leadingNonAscii: m[3],
			trailing: m[4],
			trailingNonAscii: m[5],
			trailingAscii: m[6]
		};
	}
	function isFlankedByWhitespace(side, node, options) {
		var sibling;
		var regExp;
		var isFlanked;
		if (side === "left") {
			sibling = node.previousSibling;
			regExp = / $/;
		} else {
			sibling = node.nextSibling;
			regExp = /^ /;
		}
		if (sibling) {
			if (sibling.nodeType === 3) isFlanked = regExp.test(sibling.nodeValue);
			else if (options.preformattedCode && sibling.nodeName === "CODE") isFlanked = false;
			else if (sibling.nodeType === 1 && !isBlock(sibling)) isFlanked = regExp.test(sibling.textContent);
		}
		return isFlanked;
	}
	var reduce = Array.prototype.reduce;
	function TurndownService(options) {
		if (!(this instanceof TurndownService)) return new TurndownService(options);
		var defaults = {
			rules,
			headingStyle: "setext",
			hr: "* * *",
			bulletListMarker: "*",
			codeBlockStyle: "indented",
			fence: "```",
			emDelimiter: "_",
			strongDelimiter: "**",
			linkStyle: "inlined",
			linkReferenceStyle: "full",
			br: "  ",
			preformattedCode: false,
			blankReplacement: function(content, node) {
				return node.isBlock ? "\n\n" : "";
			},
			keepReplacement: function(content, node) {
				return node.isBlock ? "\n\n" + node.outerHTML + "\n\n" : node.outerHTML;
			},
			defaultReplacement: function(content, node) {
				return node.isBlock ? "\n\n" + content + "\n\n" : content;
			}
		};
		this.options = extend$1({}, defaults, options);
		this.rules = new Rules(this.options);
	}
	TurndownService.prototype = {
		turndown: function(input) {
			if (!canConvert(input)) throw new TypeError(input + " is not a string, or an element/document/fragment node.");
			if (input === "") return "";
			var output = process$1.call(this, new RootNode(input, this.options));
			return postProcess.call(this, output);
		},
		use: function(plugin) {
			if (Array.isArray(plugin)) for (var i = 0; i < plugin.length; i++) this.use(plugin[i]);
			else if (typeof plugin === "function") plugin(this);
			else throw new TypeError("plugin must be a Function or an Array of Functions");
			return this;
		},
		addRule: function(key, rule) {
			this.rules.add(key, rule);
			return this;
		},
		keep: function(filter) {
			this.rules.keep(filter);
			return this;
		},
		remove: function(filter) {
			this.rules.remove(filter);
			return this;
		},
		escape: function(string) {
			return escapeMarkdown(string);
		}
	};
	function process$1(parentNode) {
		var self = this;
		return reduce.call(parentNode.childNodes, function(output, node) {
			node = new Node(node, self.options);
			var replacement = "";
			if (node.nodeType === 3) replacement = node.isCode ? node.nodeValue : self.escape(node.nodeValue);
			else if (node.nodeType === 1) replacement = replacementForNode.call(self, node);
			join(output, replacement);
			return output;
		}, []);
	}
	function postProcess(output) {
		var self = this;
		this.rules.forEach(function(rule) {
			if (typeof rule.append === "function") join(output, rule.append(self.options));
		});
		return output.join("").replace(/^[\t\r\n]+/, "").replace(/[\t\r\n\s]+$/, "");
	}
	function replacementForNode(node) {
		var rule = this.rules.forNode(node);
		var content = process$1.call(this, node).join("");
		var whitespace = node.flankingWhitespace;
		if (whitespace.leading || whitespace.trailing) content = content.trim();
		return whitespace.leading + rule.replacement(content, node, this.options) + whitespace.trailing;
	}
	function join(output, replacement) {
		var tail = output.pop() || "";
		var s1 = trimTrailingNewlines(tail);
		var s2 = trimLeadingNewlines(replacement);
		var nls = Math.max(tail.length - s1.length, replacement.length - s2.length);
		var separator = "\n\n".substring(0, nls);
		if (s1) output.push(s1);
		if (separator) output.push(separator);
		if (s2) output.push(s2);
	}
	function canConvert(input) {
		return input != null && (typeof input === "string" || input.nodeType && (input.nodeType === 1 || input.nodeType === 9 || input.nodeType === 11));
	}
	function matchesWildcard(text, pattern) {
		const [first, ...rest] = pattern.split("*");
		const last = rest.pop();
		if (last === void 0) return text === pattern;
		if (!text.startsWith(first)) return false;
		let at = first.length;
		for (const part of rest) {
			const found = text.indexOf(part, at);
			if (found < 0) return false;
			at = found + part.length;
		}
		return text.length - at >= last.length && text.endsWith(last);
	}
	function matchesPattern(url, pattern) {
		if (pattern instanceof RegExp) return pattern.test(url);
		const [, scheme, host, path] = /^([^:/]+):\/\/([^/]+)(\/.*)$/.exec(pattern) ?? [];
		if (scheme === void 0) return matchesWildcard(url, pattern);
		let target;
		try {
			target = new URL(url);
		} catch {
			return false;
		}
		return matchesWildcard(target.protocol, `${scheme}:`) && matchesWildcard(target.host, host) && matchesWildcard(target.pathname + target.search + target.hash, path);
	}
	function findSiteAdapter(url, adapters) {
		for (const adapter of adapters) {
			if (adapter.matchesUrl) {
				if (adapter.matchesUrl(url)) return adapter;
				continue;
			}
			for (const pattern of adapter.urlPatterns) if (matchesPattern(url, pattern)) return adapter;
		}
		return null;
	}
	var mediumAdapter = {
		name: "Medium",
		urlPatterns: ["https://medium.com/*", "https://*.medium.com/*"],
		contentSelectors: ["article", "[data-testid=\"storyContent\"]"],
		removeSelectors: [
			"header",
			"footer",
			".metabar",
			".postMetaInline",
			"[data-testid=\"storyReadTime\"]"
		],
		extractMetadata: (doc) => {
			const authorMeta = doc.querySelector("meta[property=\"author\"]");
			const tagsElements = doc.querySelectorAll("a[rel=\"tag\"]");
			return {
				author: authorMeta?.getAttribute("content") ?? void 0,
				tags: Array.from(tagsElements).map((el) => el.textContent?.trim() || "")
			};
		}
	};
	var substackAdapter = {
		name: "Substack",
		urlPatterns: ["https://*.substack.com/p/*"],
		contentSelectors: [".post-content", ".body"],
		removeSelectors: [
			".subscription-widget-wrap",
			".captioned-button-wrap",
			".share-dialog"
		],
		extractMetadata: (doc) => {
			const author = doc.querySelector(".author-name")?.textContent?.trim();
			const publishDate = doc.querySelector("time")?.getAttribute("datetime");
			return {
				author: author ?? void 0,
				date: publishDate ? new Date(publishDate).toISOString().split("T")[0] : void 0,
				tags: ["substack", "newsletter"]
			};
		}
	};
	var wikipediaAdapter = {
		name: "Wikipedia",
		urlPatterns: ["https://*.wikipedia.org/wiki/*"],
		contentSelectors: ["#mw-content-text", ".mw-parser-output"],
		removeSelectors: [
			".mw-editsection",
			".reference",
			".navbox",
			".infobox",
			"#toc",
			".sidebar"
		],
		extractMetadata: (doc) => {
			const title = doc.querySelector("#firstHeading")?.textContent?.trim();
			const categories = Array.from(doc.querySelectorAll("#mw-normal-catlinks a")).slice(1).map((a) => a.textContent?.trim() || "");
			return {
				title: title ?? void 0,
				tags: ["wikipedia", ...categories.slice(0, 5)]
			};
		}
	};
	var githubAdapter = {
		name: "GitHub",
		urlPatterns: ["https://github.com/*/*"],
		contentSelectors: [
			"article.markdown-body",
			".repository-content",
			"#readme"
		],
		removeSelectors: [".js-discussion-sidebar", ".timeline-comment-actions"],
		extractMetadata: (doc, url) => {
			const repoName = doc.querySelector("h1[itemprop=\"name\"] a")?.textContent?.trim();
			const author = new URL(url).pathname.split("/")[1];
			return {
				author,
				title: repoName ? `${author}/${repoName}` : void 0,
				tags: ["github", "repository"]
			};
		}
	};
	function getEnumValues(entries) {
		const numericValues = Object.values(entries).filter((v) => typeof v === "number");
		return Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
	}
	function joinValues(array, separator = "|") {
		return array.map((val) => stringifyPrimitive(val)).join(separator);
	}
	function jsonStringifyReplacer(_, value) {
		if (typeof value === "bigint") return value.toString();
		return value;
	}
	function cached(getter) {
		return new Cached(getter);
	}
	function nullish(input) {
		return input === null || input === void 0;
	}
	function cleanRegex(source) {
		const start = source.startsWith("^") ? 1 : 0;
		const end = source.endsWith("$") ? source.length - 1 : source.length;
		return source.slice(start, end);
	}
	function floatSafeRemainder(val, step) {
		const ratio = val / step;
		const roundedRatio = Math.round(ratio);
		const tolerance = 4 * Number.EPSILON * Math.max(Math.abs(ratio), 1);
		if (Math.abs(ratio - roundedRatio) < tolerance) return 0;
		return ratio - roundedRatio;
	}
	function assignProp(target, prop, value) {
		Object.defineProperty(target, prop, {
			value,
			writable: true,
			enumerable: true,
			configurable: true
		});
	}
	function rawShape(def) {
		const desc = Object.getOwnPropertyDescriptor(def, "shape");
		return desc?.get ? desc.get.raw : desc?.value;
	}
	function sourceShape(schema) {
		return rawShape(schema._zod.def) ?? schema._zod.def.shape;
	}
	function deferProp(target, key, getter) {
		Object.defineProperty(target, key, {
			get() {
				const value = getter();
				assignProp(this, key, value);
				return value;
			},
			enumerable: true,
			configurable: true
		});
	}
	function putProp(target, key, value) {
		if (key in target) assignProp(target, key, value);
		else target[key] = value;
	}
	function mirrorShape(target, source, keys, wrap) {
		const raw = sourceShape(source);
		for (const key of keys) {
			const desc = Object.getOwnPropertyDescriptor(raw, key);
			if (!desc.enumerable) continue;
			if (desc.get) deferProp(target, key, () => {
				const value = source._zod.def.shape[key];
				return wrap ? wrap(value, key) : value;
			});
			else putProp(target, key, wrap ? wrap(desc.value, key) : desc.value);
		}
	}
	function mirrorProps(target, source) {
		for (const key of Reflect.ownKeys(source)) {
			const desc = Object.getOwnPropertyDescriptor(source, key);
			if (!desc.enumerable) continue;
			if (desc.get) deferProp(target, key, () => source[key]);
			else putProp(target, key, desc.value);
		}
	}
	function mergeDefs(...defs) {
		const mergedDescriptors = {};
		for (const def of defs) {
			const descriptors = Object.getOwnPropertyDescriptors(def);
			Object.assign(mergedDescriptors, descriptors);
		}
		return Object.defineProperties({}, mergedDescriptors);
	}
	function esc(str) {
		return JSON.stringify(str);
	}
	function slugify(input) {
		return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
	}
	function isObject(data) {
		return typeof data === "object" && data !== null && !Array.isArray(data);
	}
	function isPlainObject(o) {
		if (isObject(o) === false) return false;
		const ctor = o.constructor;
		if (ctor === void 0) return true;
		if (typeof ctor !== "function") return true;
		const prot = ctor.prototype;
		if (isObject(prot) === false) return false;
		if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) return false;
		return true;
	}
	function shallowClone(o) {
		if (isPlainObject(o)) return { ...o };
		if (Array.isArray(o)) return [...o];
		if (o instanceof Map) return new Map(o);
		if (o instanceof Set) return new Set(o);
		return o;
	}
	function escapeRegex(str) {
		return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	}
	function clone$1(inst, def, params) {
		const cl = new inst._zod.constr(def ?? inst._zod.def);
		if (!def || params?.parent) cl._zod.parent = inst;
		return cl;
	}
	function normalizeParams(_params) {
		const params = _params;
		if (!params) return {};
		if (typeof params === "string") return { error: () => params };
		if (params?.message !== void 0) {
			if (params?.error !== void 0) throw new Error("Cannot specify both `message` and `error` params");
			params.error = params.message;
		}
		delete params.message;
		if (typeof params.error === "string") return {
			...params,
			error: () => params.error
		};
		return params;
	}
	function stringifyPrimitive(value) {
		if (typeof value === "bigint") return value.toString() + "n";
		if (typeof value === "string") return `"${value}"`;
		return `${value}`;
	}
	function optionalKeys(shape) {
		return Object.keys(shape).filter((k) => {
			return shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional";
		});
	}
	function pick(schema, mask) {
		const currDef = schema._zod.def;
		const checks = currDef.checks;
		if (checks && checks.length > 0) throw new Error(".pick() cannot be used on object schemas containing refinements");
		const newShape = {};
		mirrorShape(newShape, schema, maskedKeys(schema, mask));
		return clone$1(schema, mergeDefs(currDef, {
			shape: newShape,
			checks: []
		}));
	}
	function maskedKeys(schema, mask) {
		const raw = sourceShape(schema);
		const keys = [];
		for (const key of Reflect.ownKeys(mask)) {
			if (!Object.getOwnPropertyDescriptor(raw, key)?.enumerable) throw new Error(`Unrecognized key: "${String(key)}"`);
			if (mask[key]) keys.push(key);
		}
		return keys;
	}
	function omit(schema, mask) {
		const currDef = schema._zod.def;
		const checks = currDef.checks;
		if (checks && checks.length > 0) throw new Error(".omit() cannot be used on object schemas containing refinements");
		const omitted = new Set(maskedKeys(schema, mask));
		const newShape = {};
		mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)).filter((key) => !omitted.has(key)));
		return clone$1(schema, mergeDefs(currDef, {
			shape: newShape,
			checks: []
		}));
	}
	function extend(schema, shape) {
		if (!isPlainObject(shape)) throw new Error("Invalid input to extend: expected a plain object");
		const checks = schema._zod.def.checks;
		if (checks && checks.length > 0) {
			const existingShape = sourceShape(schema);
			for (const key of Reflect.ownKeys(shape)) if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
		}
		return clone$1(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
	}
	function extended(schema, shape) {
		const newShape = {};
		mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)));
		mirrorProps(newShape, shape);
		return newShape;
	}
	function safeExtend(schema, shape) {
		if (!isPlainObject(shape)) throw new Error("Invalid input to safeExtend: expected a plain object");
		return clone$1(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
	}
	function merge(a, b) {
		if (!b?._zod?.def) throw new Error("Invalid input to merge: expected an object schema. To merge a plain shape, use `.extend()`.");
		if (a._zod.def.checks?.length) throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
		const newShape = {};
		mirrorShape(newShape, a, Reflect.ownKeys(sourceShape(a)));
		mirrorShape(newShape, b, Reflect.ownKeys(sourceShape(b)));
		return clone$1(a, mergeDefs(a._zod.def, {
			shape: newShape,
			get catchall() {
				return b._zod.def.catchall;
			},
			checks: b._zod.def.checks ?? []
		}));
	}
	function partial(Class, schema, mask, name = "partial") {
		const checks = schema._zod.def.checks;
		if (checks && checks.length > 0) throw new Error(`.${name}() cannot be used on object schemas containing refinements`);
		const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
		const newShape = {};
		mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), Class && ((value, key) => selected && !selected.has(key) ? value : new Class({
			type: "optional",
			innerType: value
		})));
		return clone$1(schema, mergeDefs(schema._zod.def, {
			shape: newShape,
			checks: []
		}));
	}
	function required(Class, schema, mask) {
		const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
		const newShape = {};
		mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), (value, key) => selected && !selected.has(key) ? value : new Class({
			type: "nonoptional",
			innerType: value
		}));
		return clone$1(schema, mergeDefs(schema._zod.def, { shape: newShape }));
	}
	function aborted(x, startIndex = 0) {
		if (x.aborted === true) return true;
		for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue !== true) return true;
		return false;
	}
	function explicitlyAborted(x, startIndex = 0) {
		if (x.aborted === true) return true;
		for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue === false) return true;
		return false;
	}
	function prefixIssues(path, issues) {
		return issues.map((iss) => {
			var _a;
			(_a = iss).path ?? (_a.path = []);
			iss.path.unshift(path);
			return iss;
		});
	}
	function unwrapMessage(message) {
		return typeof message === "string" ? message : message?.message;
	}
	function sizeCaps(defChecks) {
		const caps = [];
		for (const ch of defChecks ?? []) {
			const d = ch._zod.def;
			if (!/_(length|size)$|_equals$/.test(d.check)) break;
			const max = d.maximum ?? d.length ?? d.size;
			if (max >= 0) caps.push([max, ch]);
		}
		return caps;
	}
	function attachSchema(issues, start, inst) {
		var _a;
		for (let i = start; i < issues.length; i++) (_a = issues[i]).schema ?? (_a.schema = inst);
	}
	function finalizeIssue(iss, ctx, config) {
		var _a;
		const traits = iss.inst?._zod?.traits;
		if (traits?.has("$ZodType")) {
			if (traits.has("$ZodCheck")) (_a = iss).schema ?? (_a.schema = iss.inst);
			else iss.schema = iss.inst;
		}
		const schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0;
		const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input";
		const full = {};
		for (const k of Object.keys(iss)) {
			if (k === "inst" || k === "schema" || k === "continue" || k === "input" || k === "__proto__") continue;
			full[k] = iss[k];
		}
		full.path ?? (full.path = []);
		full.message = message;
		if (ctx?.reportInput) full.input = iss.input;
		return full;
	}
	function codePointLength(str) {
		const units = str.length;
		if (!highSurrogate.test(str)) return units;
		let count = units;
		for (let i = 0; i < units - 1; i++) if ((str.charCodeAt(i) & 64512) === 55296 && (str.charCodeAt(i + 1) & 64512) === 56320) {
			count--;
			i++;
		}
		return count;
	}
	function getLengthableOrigin(input) {
		if (Array.isArray(input)) return "array";
		if (typeof input === "string") return "string";
		return "unknown";
	}
	function parsedType(data) {
		const t = typeof data;
		switch (t) {
			case "number": return Number.isNaN(data) ? "nan" : "number";
			case "object": {
				if (data === null) return "null";
				if (Array.isArray(data)) return "array";
				const obj = data;
				if (obj && Object.getPrototypeOf(obj) !== Object.prototype && "constructor" in obj && obj.constructor) return obj.constructor.name;
			}
		}
		return t;
	}
	function issue(...args) {
		const [iss, input, inst] = args;
		if (typeof iss === "string") return {
			message: iss,
			code: "custom",
			input,
			inst
		};
		return { ...iss };
	}
	function members(proto, table) {
		for (const key in table) {
			const desc = Object.getOwnPropertyDescriptor(table, key);
			if (desc.get) Object.defineProperty(proto, key, {
				...desc,
				enumerable: false
			});
			else defineBound(proto, key, desc.value);
		}
	}
	function own$1(inst, key, value, enumerable = true) {
		Object.defineProperty(inst, key, {
			configurable: true,
			writable: true,
			enumerable,
			value
		});
		return value;
	}
	function hide(inst, key, value) {
		return own$1(inst, key, value, false);
	}
	function derived(computes, table) {
		for (const key in computes) {
			const compute = computes[key];
			Object.defineProperty(table, key, {
				configurable: true,
				enumerable: true,
				get() {
					return own$1(this, key, compute(this));
				},
				set(value) {
					own$1(this, key, value);
				}
			});
		}
		return table;
	}
	function defineBound(proto, key, fn) {
		Object.defineProperty(proto, key, {
			configurable: true,
			get() {
				return this == null ? fn : own$1(this, key, fn.bind(this));
			},
			set(value) {
				own$1(this, key, value);
			}
		});
	}
	function claim(inst, sentinel) {
		const proto = Object.getPrototypeOf(inst);
		return sentinel in proto ? void 0 : proto;
	}
	function defineLazyInternal(inst, key, compute) {
		const proto = Object.getPrototypeOf(inst._zod);
		if (key in proto && installing !== inst._zod) {
			installing = void 0;
			return;
		}
		installing = inst._zod;
		Object.defineProperty(proto, key, {
			configurable: true,
			get() {
				Object.defineProperty(this, key, breaker);
				const outer = broke;
				broke = false;
				try {
					const value = compute(this);
					if (broke) delete this[key];
					else Object.defineProperty(this, key, {
						configurable: true,
						writable: true,
						value
					});
					broke = broke || outer;
					return value;
				} catch (err) {
					delete this[key];
					broke = broke || outer;
					throw err;
				}
			},
			set(value) {
				Object.defineProperty(this, key, {
					configurable: true,
					writable: true,
					value
				});
			}
		});
	}
	function installLazyProp(inst, key, make, enumerable) {
		const proto = claim(inst, key);
		if (!proto) return;
		Object.defineProperty(proto, key, {
			configurable: true,
			get() {
				const desc = {
					configurable: true,
					writable: true,
					enumerable,
					value: void 0
				};
				Object.defineProperty(this, key, desc);
				desc.value = make(this);
				Object.defineProperty(this, key, desc);
				return desc.value;
			},
			set(value) {
				Object.defineProperty(this, key, {
					configurable: true,
					writable: true,
					enumerable,
					value
				});
			}
		});
	}
	function constantCatch(value) {
		const fn = () => value;
		fn[CONSTANT_CATCH] = true;
		return fn;
	}
	var Cached, captureStackTrace, allowsEval, propertyKeyTypes, NUMBER_FORMAT_RANGES, BIGINT_FORMAT_RANGES, highSurrogate, installing, broke, breaker, CONSTANT_CATCH;
	var init_util = __esmMin((() => {
		init_core$1();
		Cached = class {
			constructor(getter) {
				this._getter = getter;
				this._value = void 0;
			}
			get value() {
				const getter = this._getter;
				if (getter !== void 0) {
					this._value = getter();
					this._getter = void 0;
				}
				return this._value;
			}
		};
		captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {};
		allowsEval = cached(() => {
			if (globalConfig.jitless) return false;
			if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) return false;
			try {
				new Function("");
				return true;
			} catch (_) {
				return false;
			}
		});
		propertyKeyTypes = new Set([
			"string",
			"number",
			"symbol"
		]);
		NUMBER_FORMAT_RANGES = (() => ({
			safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
			int32: [-0x80000000, 0x7fffffff],
			uint32: [0, 0xffffffff],
			float32: [-34028234663852886e22, 34028234663852886e22],
			float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
		}))();
		BIGINT_FORMAT_RANGES = {
			int64: [BigInt("-9223372036854775808"), BigInt("9223372036854775807")],
			uint64: [BigInt(0), BigInt("18446744073709551615")]
		};
		highSurrogate = /[\uD800-\uDBFF]/;
		broke = false;
		breaker = {
			configurable: true,
			get() {
				broke = true;
			}
		};
		CONSTANT_CATCH = "~constantCatch";
	}));
	function newError(Definition) {
		const E = _E;
		if (E) {
			const saved = E.stackTraceLimit;
			if (typeof saved === "number") {
				try {
					E.stackTraceLimit = 0;
				} catch {
					_E = null;
					return new Definition();
				}
				try {
					return new Definition();
				} finally {
					E.stackTraceLimit = saved;
				}
			}
		}
		return new Definition();
	}
	function $constructor(name, initializer, proto, params) {
		function Internals(def) {
			this.def = def;
			this.constr = _;
			this.traits = new Set();
		}
		Internals.prototype = {};
		const protoMembers = proto;
		const initialized = protoMembers && new WeakSet();
		function init(inst, def) {
			if (!inst._zod) {
				_zodDesc.value = new Internals(def);
				try {
					Object.defineProperty(inst, "_zod", _zodDesc);
				} finally {
					_zodDesc.value = void 0;
				}
			} else if (inst._zod.traits.has(name)) return;
			inst._zod.traits.add(name);
			initializer(inst, def);
			if (initialized) {
				const own = Object.getPrototypeOf(inst);
				const ctorProto = inst._zod.constr.prototype;
				let up = own;
				while (up && up !== ctorProto) up = Object.getPrototypeOf(up);
				const target = up ?? own;
				if (!initialized.has(target)) {
					initialized.add(target);
					members(target, protoMembers);
				}
			}
			const proto = _.prototype;
			for (const k in proto) {
				if (!Object.prototype.hasOwnProperty.call(proto, k)) continue;
				if (!(k in inst)) inst[k] = proto[k].bind(inst);
			}
		}
		const Parent = params?.Parent ?? Object;
		class Definition extends Parent {}
		Object.defineProperty(Definition, "name", { value: name });
		function _(def) {
			const inst = params?.Parent ? newError(Definition) : this;
			init(inst, def);
			const deferred = inst._zod.deferred;
			if (deferred) {
				for (const fn of deferred) fn();
				inst._zod.deferred = void 0;
			}
			const pp = globalThis.__zod_globalConfig?.postProcessor;
			if (pp) pp(inst);
			return inst;
		}
		Object.defineProperty(_, "init", { value: init });
		Object.defineProperty(_, Symbol.hasInstance, { value: (inst) => {
			if (params?.Parent && inst instanceof params.Parent) return true;
			return inst?._zod?.traits?.has(name);
		} });
		Object.defineProperty(_, "name", { value: name });
		return _;
	}
	function config(newConfig) {
		if (newConfig) Object.assign(globalConfig, newConfig);
		return globalConfig;
	}
	var _a$1, _zodDesc, _E, $ZodAsyncError, $ZodEncodeError, globalConfig;
	var init_core$1 = __esmMin((() => {
		init_util();
		_zodDesc = {
			value: void 0,
			enumerable: false
		};
		_E = "captureStackTrace" in Error ? Error : null;
		$ZodAsyncError = class extends Error {
			constructor() {
				super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
			}
		};
		$ZodEncodeError = class extends Error {
			constructor(name) {
				super(`Encountered unidirectional transform during encode: ${name}`);
				this.name = "ZodEncodeError";
			}
		};
		(_a$1 = globalThis).__zod_globalConfig ?? (_a$1.__zod_globalConfig = {});
		globalConfig = globalThis.__zod_globalConfig;
	}));
	function _getMessage() {
		const internals = this._zod;
		internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2));
		return internals.message;
	}
	function _setMessage(value) {
		this._zod.message = value;
	}
	function node(obj, key, make) {
		if (!Object.prototype.hasOwnProperty.call(obj, key)) {
			if (key === "__proto__") Object.defineProperty(obj, key, {
				value: make(),
				writable: true,
				enumerable: true,
				configurable: true
			});
			else obj[key] = make();
		}
		return obj[key];
	}
	function flattenError(error, mapper = (issue) => issue.message) {
		const fieldErrors = {};
		const formErrors = [];
		for (const sub of error.issues) if (sub.path.length > 0) node(fieldErrors, sub.path[0], () => []).push(mapper(sub));
		else formErrors.push(mapper(sub));
		return {
			formErrors,
			fieldErrors
		};
	}
	function formatError(error, mapper = (issue) => issue.message) {
		const fieldErrors = { _errors: [] };
		const processError = (error, path = []) => {
			for (const issue of error.issues) if (issue.code === "invalid_union" && issue.errors.length) issue.errors.map((issues) => processError({ issues }, [...path, ...issue.path]));
			else if (issue.code === "invalid_key") processError({ issues: issue.issues }, [...path, ...issue.path]);
			else if (issue.code === "invalid_element") processError({ issues: issue.issues }, [...path, ...issue.path]);
			else {
				const fullpath = [...path, ...issue.path];
				if (fullpath.length === 0) fieldErrors._errors.push(mapper(issue));
				else {
					let curr = fieldErrors;
					let i = 0;
					while (i < fullpath.length) {
						const el = fullpath[i];
						const terminal = i === fullpath.length - 1;
						if (el === "_errors") {
							if (terminal) curr._errors.push(mapper(issue));
							i++;
							continue;
						}
						if (!Object.prototype.hasOwnProperty.call(curr, el)) Object.defineProperty(curr, el, {
							value: { _errors: [] },
							enumerable: true,
							writable: true,
							configurable: true
						});
						const node = curr[el];
						if (terminal) node._errors.push(mapper(issue));
						curr = node;
						i++;
					}
				}
			}
		};
		processError(error);
		return fieldErrors;
	}
	var _messageDesc, _issuesDesc, _installedToString, initializer$1, $ZodError;
	var init_errors$1 = __esmMin((() => {
		init_core$1();
		init_util();
		_messageDesc = {
			get: _getMessage,
			set: _setMessage,
			enumerable: true,
			configurable: true
		};
		_issuesDesc = {
			value: void 0,
			enumerable: false
		};
		_installedToString = new WeakSet([Object.prototype, Error.prototype]);
		initializer$1 = (inst, def) => {
			inst.name = "$ZodError";
			_issuesDesc.value = def;
			Object.defineProperty(inst, "issues", _issuesDesc);
			_issuesDesc.value = void 0;
			Object.defineProperty(inst, "message", _messageDesc);
			const proto = Object.getPrototypeOf(inst);
			if (!_installedToString.has(proto)) {
				_installedToString.add(proto);
				Object.defineProperty(proto, "toString", {
					configurable: true,
					enumerable: false,
					get() {
						const value = () => this.message;
						Object.defineProperty(this, "toString", {
							value,
							configurable: true,
							writable: true
						});
						return value;
					},
					set(value) {
						Object.defineProperty(this, "toString", {
							value,
							configurable: true,
							writable: true
						});
					}
				});
			}
		};
		$ZodError = $constructor("$ZodError", initializer$1);
	}));
	function finalizeParams(callee, params) {
		return {
			callee: params?.callee ?? callee,
			Err: params?.Err
		};
	}
	function failure(Err, issues, ctx) {
		let error;
		return {
			success: false,
			get error() {
				if (!error) {
					error = new Err(issues.map((iss) => finalizeIssue(iss, ctx, config())));
					issues = void 0;
					ctx = void 0;
				}
				return error;
			},
			set error(e) {
				error = e;
				issues = void 0;
				ctx = void 0;
			}
		};
	}
	function validateFallback(schema, value, _ctx) {
		const ctx = _ctx ? {
			..._ctx,
			async: false,
			abortEarly: true
		} : {
			async: false,
			abortEarly: true
		};
		const fallbackRun = schema._zod.bag.fallbackRun;
		let result;
		if (fallbackRun) {
			ctx[COMPILE_FALLBACK] = true;
			result = fallbackRun({
				value,
				issues: []
			}, ctx);
		} else result = schema._zod.run({
			value,
			issues: []
		}, ctx);
		if (result instanceof Promise) throw new $ZodAsyncError();
		return result.issues.length === 0;
	}
	var _parse, _parseAsync, _safeParse, _safeParseAsync, COMPILE_INVALID, COMPILE_FALLBACK, validate, validateAsync$1, _encode, _decode, _encodeAsync, _decodeAsync, _safeEncode, _safeDecode, _safeEncodeAsync, _safeDecodeAsync;
	var init_parse$1 = __esmMin((() => {
		init_core$1();
		init_util();
		_parse = (_Err) => {
			const fn = (schema, value, _ctx, _params) => {
				const ctx = _ctx ? {
					..._ctx,
					async: false
				} : { async: false };
				const result = schema._zod.run({
					value,
					issues: []
				}, ctx);
				if (result instanceof Promise) throw new $ZodAsyncError();
				if (result.issues.length) {
					const e = new ((_params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
					captureStackTrace(e, _params?.callee ?? fn);
					throw e;
				}
				return result.value;
			};
			return fn;
		};
		_parseAsync = (_Err) => {
			const fn = async (schema, value, _ctx, params) => {
				const ctx = _ctx ? {
					..._ctx,
					async: true
				} : { async: true };
				let result = schema._zod.run({
					value,
					issues: []
				}, ctx);
				if (result instanceof Promise) result = await result;
				if (result.issues.length) {
					const e = new ((params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
					captureStackTrace(e, params?.callee ?? fn);
					throw e;
				}
				return result.value;
			};
			return fn;
		};
		_safeParse = (_Err) => (schema, value, _ctx) => {
			const ctx = _ctx ? {
				..._ctx,
				async: false
			} : { async: false };
			const result = schema._zod.run({
				value,
				issues: []
			}, ctx);
			if (result instanceof Promise) throw new $ZodAsyncError();
			return result.issues.length ? failure(_Err, result.issues, ctx) : {
				success: true,
				data: result.value
			};
		};
		_safeParseAsync = (_Err) => async (schema, value, _ctx) => {
			const ctx = _ctx ? {
				..._ctx,
				async: true
			} : { async: true };
			let result = schema._zod.run({
				value,
				issues: []
			}, ctx);
			if (result instanceof Promise) result = await result;
			return result.issues.length ? failure(_Err, result.issues, ctx) : {
				success: true,
				data: result.value
			};
		};
		COMPILE_INVALID = Symbol.for("zod.compile.invalid");
		COMPILE_FALLBACK = Symbol.for("zod.compile.fallback");
		validate = ((schema, value, _ctx) => {
			const validator = schema._zod.bag.validator;
			if (validator !== void 0) {
				if (validator(value) !== COMPILE_INVALID) return true;
				if (validator.definite === true && _ctx === void 0) return false;
			}
			return validateFallback(schema, value, _ctx);
		});
		validateAsync$1 = async (schema, value, _ctx) => {
			const ctx = _ctx ? {
				..._ctx,
				async: true,
				abortEarly: true
			} : {
				async: true,
				abortEarly: true
			};
			let result = schema._zod.run({
				value,
				issues: []
			}, ctx);
			if (result instanceof Promise) result = await result;
			return result.issues.length === 0;
		};
		_encode = (_Err) => {
			const parse = _parse(_Err);
			const fn = (schema, value, _ctx, _params) => {
				const ctx = _ctx ? {
					..._ctx,
					direction: "backward"
				} : { direction: "backward" };
				return parse(schema, value, ctx, finalizeParams(fn, _params));
			};
			return fn;
		};
		_decode = (_Err) => {
			const parse = _parse(_Err);
			const fn = (schema, value, _ctx, _params) => {
				return parse(schema, value, _ctx, finalizeParams(fn, _params));
			};
			return fn;
		};
		_encodeAsync = (_Err) => {
			const parseAsync = _parseAsync(_Err);
			const fn = async (schema, value, _ctx, _params) => {
				const ctx = _ctx ? {
					..._ctx,
					direction: "backward"
				} : { direction: "backward" };
				return await parseAsync(schema, value, ctx, finalizeParams(fn, _params));
			};
			return fn;
		};
		_decodeAsync = (_Err) => {
			const parseAsync = _parseAsync(_Err);
			const fn = async (schema, value, _ctx, _params) => {
				return await parseAsync(schema, value, _ctx, finalizeParams(fn, _params));
			};
			return fn;
		};
		_safeEncode = (_Err) => (schema, value, _ctx) => {
			const ctx = _ctx ? {
				..._ctx,
				direction: "backward"
			} : { direction: "backward" };
			return _safeParse(_Err)(schema, value, ctx);
		};
		_safeDecode = (_Err) => (schema, value, _ctx) => {
			return _safeParse(_Err)(schema, value, _ctx);
		};
		_safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
			const ctx = _ctx ? {
				..._ctx,
				direction: "backward"
			} : { direction: "backward" };
			return _safeParseAsync(_Err)(schema, value, ctx);
		};
		_safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
			return _safeParseAsync(_Err)(schema, value, _ctx);
		};
	}));
	function nanoidOfLength(length) {
		return new RegExp(`^[a-zA-Z0-9_-]{${length}}$`);
	}
	function emoji() {
		return new RegExp(_emoji$1, "u");
	}
	function anchor(source) {
		return new RegExp(`^${source}$`);
	}
	function timeSource(args) {
		const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
		return typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : args.seconds ? `${hhmm}:[0-5]\\d(?:\\.\\d+)?` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
	}
	function time(args) {
		return new RegExp(`^${timeSource(args)}$`);
	}
	function datetime(args) {
		const opts = ["Z"];
		if (args.offset) opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
		const qualified = `${timeSource({
			precision: args.precision,
			seconds: true
		})}(?:${opts.join("|")})`;
		const timeRegex = args.local ? `${qualified}|${timeSource({ precision: args.precision })}` : qualified;
		return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
	}
	var cuid, cuid2, ulid, xid, ksuid, nanoid, duration, guid, uuid, email, _emoji$1, ipv4, ipv6, cidrv4, cidrv6, base64, base64url, httpProtocol, e164, dateSource, date, anyString, integer, number$1, boolean$1, lowercase, uppercase;
	var init_regexes = __esmMin((() => {
		cuid = /^[cC][0-9a-z]{6,}$/;
		cuid2 = /^[0-9a-z]+$/;
		ulid = /^[0-7][0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{25}$/;
		xid = /^[0-9a-vA-V]{20}$/;
		ksuid = /^[A-Za-z0-9]{27}$/;
		nanoid = /^[a-zA-Z0-9_-]{21}$/;
		duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
		guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
		uuid = (version) => {
			if (!version) return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
			return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
		};
		email = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
		_emoji$1 = `^(?=[\\s\\S]*[\\p{Extended_Pictographic}\\p{Regional_Indicator}\\u20E3])[\\p{Extended_Pictographic}\\p{Emoji_Component}]+$`;
		ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
		ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
		cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
		cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
		base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
		base64url = /^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2,3})?$/;
		httpProtocol = /^https?$/;
		e164 = /^\+[1-9]\d{6,14}$/;
		dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
		date = anchor(dateSource);
		anyString = /^[\s\S]{0,}$/;
		integer = /^-?\d+$/;
		number$1 = /^-?\d+(?:\.\d+)?$/;
		boolean$1 = /^(?:true|false)$/i;
		lowercase = /^[^A-Z]*$/;
		uppercase = /^[^a-z]*$/;
	}));
	var $ZodCheck, _whenHasLength, numericOriginMap, $ZodCheckLessThan, $ZodCheckGreaterThan, $ZodCheckMultipleOf, $ZodCheckNumberFormat, $ZodCheckMaxLength, $ZodCheckMinLength, $ZodCheckLengthEquals, $ZodCheckStringFormat, $ZodCheckRegex, $ZodCheckLowerCase, $ZodCheckUpperCase, $ZodCheckIncludes, $ZodCheckStartsWith, $ZodCheckEndsWith, $ZodCheckOverwrite;
	var init_checks$1 = __esmMin((() => {
		init_core$1();
		init_regexes();
		init_util();
		$ZodCheck = $constructor("$ZodCheck", (inst, def) => {
			var _a;
			inst._zod ?? (inst._zod = {});
			inst._zod.def = def;
			(_a = inst._zod).onattach ?? (_a.onattach = []);
		});
		_whenHasLength = (payload) => {
			const val = payload.value;
			return !nullish(val) && val.length !== void 0;
		};
		numericOriginMap = {
			number: "number",
			bigint: "bigint",
			object: "date"
		};
		$ZodCheckLessThan = $constructor("$ZodCheckLessThan", (inst, def) => {
			$ZodCheck.init(inst, def);
			const origin = numericOriginMap[typeof def.value];
			inst._zod.check = (payload) => {
				if (def.inclusive ? payload.value <= def.value : payload.value < def.value) return;
				payload.issues.push({
					origin: numericOriginMap[typeof payload.value] ?? origin,
					code: "too_big",
					maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
					input: payload.value,
					inclusive: def.inclusive,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckGreaterThan = $constructor("$ZodCheckGreaterThan", (inst, def) => {
			$ZodCheck.init(inst, def);
			const origin = numericOriginMap[typeof def.value];
			inst._zod.check = (payload) => {
				if (def.inclusive ? payload.value >= def.value : payload.value > def.value) return;
				payload.issues.push({
					origin: numericOriginMap[typeof payload.value] ?? origin,
					code: "too_small",
					minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
					input: payload.value,
					inclusive: def.inclusive,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckMultipleOf = $constructor("$ZodCheckMultipleOf", (inst, def) => {
			$ZodCheck.init(inst, def);
			inst._zod.check = (payload) => {
				if (typeof payload.value !== typeof def.value) throw new Error("Cannot mix number and bigint in multiple_of check.");
				if (typeof payload.value === "bigint" ? def.value !== BigInt(0) && payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0) return;
				payload.issues.push({
					origin: typeof payload.value,
					code: "not_multiple_of",
					divisor: def.value,
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckNumberFormat = $constructor("$ZodCheckNumberFormat", (inst, def) => {
			$ZodCheck.init(inst, def);
			def.format = def.format || "float64";
			const isInt = def.format?.includes("int");
			const origin = isInt ? "int" : "number";
			const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
			inst._zod.check = (payload) => {
				const input = payload.value;
				if (isInt) {
					if (!Number.isInteger(input)) {
						payload.issues.push({
							expected: origin,
							format: def.format,
							code: "invalid_type",
							continue: false,
							input,
							inst
						});
						return;
					}
					if (!Number.isSafeInteger(input)) {
						if (input > 0) payload.issues.push({
							input,
							code: "too_big",
							maximum: Number.MAX_SAFE_INTEGER,
							note: "Integers must be within the safe integer range.",
							inst,
							origin,
							inclusive: true,
							continue: !def.abort
						});
						else payload.issues.push({
							input,
							code: "too_small",
							minimum: Number.MIN_SAFE_INTEGER,
							note: "Integers must be within the safe integer range.",
							inst,
							origin,
							inclusive: true,
							continue: !def.abort
						});
						return;
					}
				}
				if (input < minimum) payload.issues.push({
					origin: "number",
					input,
					code: "too_small",
					minimum,
					inclusive: true,
					inst,
					continue: !def.abort
				});
				if (input > maximum) payload.issues.push({
					origin: "number",
					input,
					code: "too_big",
					maximum,
					inclusive: true,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckMaxLength = $constructor("$ZodCheckMaxLength", (inst, def) => {
			var _a;
			$ZodCheck.init(inst, def);
			(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
			inst._zod.check = (payload) => {
				const input = payload.value;
				const units = input.length;
				if ((typeof input === "string" && units > def.maximum ? codePointLength(input) : units) <= def.maximum) return;
				const origin = getLengthableOrigin(input);
				payload.issues.push({
					origin,
					code: "too_big",
					maximum: def.maximum,
					inclusive: true,
					input,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckMinLength = $constructor("$ZodCheckMinLength", (inst, def) => {
			var _a;
			$ZodCheck.init(inst, def);
			(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
			inst._zod.check = (payload) => {
				const input = payload.value;
				const units = input.length;
				if ((typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units) >= def.minimum) return;
				const origin = getLengthableOrigin(input);
				payload.issues.push({
					origin,
					code: "too_small",
					minimum: def.minimum,
					inclusive: true,
					input,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckLengthEquals = $constructor("$ZodCheckLengthEquals", (inst, def) => {
			var _a;
			$ZodCheck.init(inst, def);
			(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
			inst._zod.check = (payload) => {
				const input = payload.value;
				const units = input.length;
				const length = typeof input === "string" && units >= def.length && units <= def.length * 2 ? codePointLength(input) : units;
				if (length === def.length) return;
				const origin = getLengthableOrigin(input);
				const tooBig = length > def.length;
				payload.issues.push({
					origin,
					...tooBig ? {
						code: "too_big",
						maximum: def.length
					} : {
						code: "too_small",
						minimum: def.length
					},
					inclusive: true,
					exact: true,
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckStringFormat = $constructor("$ZodCheckStringFormat", (inst, def) => {
			var _a, _b;
			$ZodCheck.init(inst, def);
			if (def.pattern) (_a = inst._zod).check ?? (_a.check = (payload) => {
				def.pattern.lastIndex = 0;
				if (def.pattern.test(payload.value)) return;
				payload.issues.push({
					origin: "string",
					code: "invalid_format",
					format: def.format,
					input: payload.value,
					...def.pattern ? { pattern: def.pattern.toString() } : {},
					inst,
					continue: !def.abort
				});
			});
			else (_b = inst._zod).check ?? (_b.check = () => {});
		});
		$ZodCheckRegex = $constructor("$ZodCheckRegex", (inst, def) => {
			$ZodCheckStringFormat.init(inst, def);
			inst._zod.check = (payload) => {
				def.pattern.lastIndex = 0;
				if (def.pattern.test(payload.value)) return;
				payload.issues.push({
					origin: "string",
					code: "invalid_format",
					format: "regex",
					input: payload.value,
					pattern: def.pattern.toString(),
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckLowerCase = $constructor("$ZodCheckLowerCase", (inst, def) => {
			def.pattern ?? (def.pattern = lowercase);
			$ZodCheckStringFormat.init(inst, def);
		});
		$ZodCheckUpperCase = $constructor("$ZodCheckUpperCase", (inst, def) => {
			def.pattern ?? (def.pattern = uppercase);
			$ZodCheckStringFormat.init(inst, def);
		});
		$ZodCheckIncludes = $constructor("$ZodCheckIncludes", (inst, def) => {
			$ZodCheck.init(inst, def);
			const escapedRegex = escapeRegex(def.includes);
			def.pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position},}${escapedRegex}` : escapedRegex);
			inst._zod.check = (payload) => {
				if (payload.value.includes(def.includes, def.position)) return;
				payload.issues.push({
					origin: "string",
					code: "invalid_format",
					format: "includes",
					includes: def.includes,
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckStartsWith = $constructor("$ZodCheckStartsWith", (inst, def) => {
			$ZodCheck.init(inst, def);
			const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
			def.pattern ?? (def.pattern = pattern);
			inst._zod.check = (payload) => {
				if (payload.value.startsWith(def.prefix)) return;
				payload.issues.push({
					origin: "string",
					code: "invalid_format",
					format: "starts_with",
					prefix: def.prefix,
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckEndsWith = $constructor("$ZodCheckEndsWith", (inst, def) => {
			$ZodCheck.init(inst, def);
			const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
			def.pattern ?? (def.pattern = pattern);
			inst._zod.check = (payload) => {
				if (payload.value.endsWith(def.suffix)) return;
				payload.issues.push({
					origin: "string",
					code: "invalid_format",
					format: "ends_with",
					suffix: def.suffix,
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCheckOverwrite = $constructor("$ZodCheckOverwrite", (inst, def) => {
			$ZodCheck.init(inst, def);
			inst._zod.check = (payload) => {
				payload.value = def.tx(payload.value);
			};
		});
	}));
	var Doc;
	var init_doc = __esmMin((() => {
		Doc = class {
			constructor(args = [], closed = {}) {
				this.content = [];
				this.indent = 0;
				this.args = args;
				this.closed = closed;
			}
			indented(fn) {
				this.indent += 1;
				try {
					fn(this);
				} finally {
					this.indent -= 1;
				}
			}
			write(arg) {
				if (typeof arg === "function") {
					arg(this, { execution: "sync" });
					arg(this, { execution: "async" });
					return;
				}
				const lines = arg.split("\n").filter((x) => x);
				const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
				const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
				for (const line of dedented) this.content.push(line);
			}
			compile() {
				const F = Function;
				const content = this?.content ?? [``];
				return new F(...Object.keys(this.closed), `return function (${this.args.join(", ")}) {\n${content.join("\n")}\n};`)(...Object.values(this.closed));
			}
		};
	}));
	var version;
	var init_versions = __esmMin((() => {
		version = {
			major: 4,
			minor: 6,
			patch: 7
		};
	}));
	async function validateAsync(inst, value) {
		const ctx = { async: true };
		return toStandardResult(await inst._zod.run({
			value,
			issues: []
		}, ctx), ctx);
	}
	function standardProps(inst) {
		return {
			validate: (value) => {
				const ctx = { async: false };
				try {
					const r = inst._zod.run({
						value,
						issues: []
					}, ctx);
					if (!(r instanceof Promise)) return toStandardResult(r, ctx);
				} catch (_) {}
				return validateAsync(inst, value);
			},
			vendor: "zod",
			version: 1
		};
	}
	function canParseURL(input) {
		try {
			if (typeof URL !== "undefined" && typeof URL.canParse === "function") return URL.canParse(input);
			new URL(input);
			return true;
		} catch {
			return false;
		}
	}
	function validateURL(trimmed, def) {
		if (!("normalize" in def) && !("hostname" in def) && !("protocol" in def)) return canParseURL(trimmed) || 2;
		return parseURLObject(trimmed, def);
	}
	function parseURLObject(trimmed, def) {
		if (!def.normalize && def.protocol?.source === httpProtocol.source && !/^https?:\/\//i.test(trimmed)) return 1;
		try {
			if (typeof URL !== "undefined") {
				const URLStatic = URL;
				if (typeof URLStatic.parse === "function") return URLStatic.parse(trimmed) ?? 2;
			}
			return new URL(trimmed);
		} catch {
			return 2;
		}
	}
	function stripTabAndNewline(value) {
		return value.replace(asciiTabOrNewline, "");
	}
	function urlHostnameOk(url, hostname) {
		hostname.lastIndex = 0;
		return hostname.test(url.hostname);
	}
	function urlProtocolOk(url, protocol) {
		protocol.lastIndex = 0;
		return protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol);
	}
	function isValidIPv6(value) {
		if (!ipv6Alphabet.test(value)) return false;
		return canParseURL(`http://[${value}]`);
	}
	function isValidCIDRv6(value) {
		const parts = value.split("/");
		if (parts.length !== 2) return false;
		const [address, prefix] = parts;
		if (!prefix) return false;
		const prefixNum = Number(prefix);
		if (`${prefixNum}` !== prefix) return false;
		if (prefixNum < 0 || prefixNum > 128) return false;
		return isValidIPv6(address);
	}
	function isValidBase64(data) {
		if (data === "") return true;
		if (/\s/.test(data)) return false;
		if (data.length % 4 !== 0) return false;
		try {
			atob(data);
			return true;
		} catch {
			return false;
		}
	}
	function isValidBase64URL(data) {
		if (!base64urlCharset.test(data)) return false;
		const base64 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
		return isValidBase64(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
	}
	function isValidJWT(token, algorithm = null) {
		try {
			const tokensParts = token.split(".");
			if (tokensParts.length !== 3) return false;
			const [header] = tokensParts;
			if (!header) return false;
			const parsedHeader = JSON.parse(atob(header));
			if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT") return false;
			if (!parsedHeader.alg) return false;
			if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm)) return false;
			return true;
		} catch {
			return false;
		}
	}
	function capSize(inst, size) {
		const caps = sizeCaps(inst._zod.def.checks);
		if (!caps.length) return;
		const cap = Math.min(...caps.map((c) => c[0]));
		const parse = inst._zod.parse;
		inst._zod.parse = (payload, ctx) => {
			const n = size(payload.value);
			if (n > cap && !ctx?.skipChecks && ctx?.direction !== "backward") {
				for (const [max, ch] of sizeCaps(inst._zod.def.checks)) if (n > max && ch._zod.def.when(payload)) {
					const start = payload.issues.length;
					ch._zod.check(payload);
					payload.issues[start].continue = false;
					attachSchema(payload.issues, start, inst);
					return payload;
				}
			}
			return parse(payload, ctx);
		};
	}
	function handleArrayResult(result, final, index) {
		if (result.issues.length) final.issues.push(...prefixIssues(index, result.issues));
		final.value[index] = result.value;
	}
	function handlePropertyResult(result, final, key, input, optin, optout) {
		const isPresent = key in input;
		const isOptionalOut = optout === "optional";
		if (!isPresent && isOptionalOut && optin === "optional") return;
		if (result.issues.length) {
			if (optin !== void 0 && isOptionalOut && !isPresent) return;
			final.issues.push(...prefixIssues(key, result.issues));
		}
		if (!isPresent && optin === void 0) {
			if (!result.issues.length) final.issues.push({
				code: "invalid_type",
				expected: "nonoptional",
				input: void 0,
				path: [key]
			});
			return;
		}
		if (result.value === void 0) {
			if (isPresent || optin === "defaulted" && !isOptionalOut) final.value[key] = void 0;
		} else final.value[key] = result.value;
	}
	function normalizeDef(def) {
		const keys = Object.keys(def.shape);
		const ownSymbols = Object.getOwnPropertySymbols(def.shape);
		const symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS;
		const allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
		for (const k of allKeys) if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) throw new Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
		const okeys = optionalKeys(def.shape);
		return {
			...def,
			allKeys,
			symbolKeys,
			keySet: new Set(keys),
			numKeys: keys.length,
			optionalKeys: new Set(okeys)
		};
	}
	function handleCatchall(proms, input, payload, ctx, def, inst, abortEarly) {
		const unrecognized = [];
		const keySet = def.keySet;
		const _catchall = def.catchall._zod;
		const t = _catchall.def.type;
		const optin = _catchall.optin;
		const optout = _catchall.optout;
		let seen = 0;
		for (const key in input) {
			if (abortEarly && payload.issues.length !== seen) {
				if (aborted(payload, seen)) break;
				seen = payload.issues.length;
			}
			if (keySet.has(key)) continue;
			if (key === "__proto__") {
				if (t === "never") unrecognized.push(key);
				continue;
			}
			if (t === "never") {
				unrecognized.push(key);
				continue;
			}
			const r = _catchall.run({
				value: input[key],
				issues: []
			}, ctx);
			if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
			else handlePropertyResult(r, payload, key, input, optin, optout);
		}
		if (unrecognized.length) payload.issues.push({
			code: "unrecognized_keys",
			keys: unrecognized,
			input,
			inst,
			continue: true
		});
		if (!proms.length) return payload;
		return Promise.all(proms).then(() => {
			return payload;
		});
	}
	function handleUnionResults(results, final, inst, ctx) {
		for (const result of results) if (result.issues.length === 0) {
			final.value = result.value;
			return final;
		}
		const nonaborted = results.filter((r) => !aborted(r));
		if (nonaborted.length === 1) {
			final.value = nonaborted[0].value;
			return nonaborted[0];
		}
		final.issues.push({
			code: "invalid_union",
			input: final.value,
			inst,
			errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
		});
		return final;
	}
	function mergeValues(a, b) {
		if (a === b) return {
			valid: true,
			data: a
		};
		if (a instanceof Date && b instanceof Date && +a === +b) return {
			valid: true,
			data: a
		};
		if (isPlainObject(a) && isPlainObject(b)) {
			const bKeys = Object.keys(b);
			const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
			const newObj = {
				...a,
				...b
			};
			if (Object.prototype.hasOwnProperty.call(newObj, "__proto__")) delete newObj.__proto__;
			for (const key of sharedKeys) {
				if (key === "__proto__") continue;
				const sharedValue = mergeValues(a[key], b[key]);
				if (!sharedValue.valid) return {
					valid: false,
					mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
				};
				newObj[key] = sharedValue.data;
			}
			return {
				valid: true,
				data: newObj
			};
		}
		if (Array.isArray(a) && Array.isArray(b)) {
			if (a.length !== b.length) return {
				valid: false,
				mergeErrorPath: []
			};
			const newArray = [];
			for (let index = 0; index < a.length; index++) {
				const sharedValue = mergeValues(a[index], b[index]);
				if (!sharedValue.valid) return {
					valid: false,
					mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
				};
				newArray.push(sharedValue.data);
			}
			return {
				valid: true,
				data: newArray
			};
		}
		return {
			valid: false,
			mergeErrorPath: []
		};
	}
	function handleIntersectionResults(result, left, right) {
		const unrecKeys = new Map();
		let unrecIssue;
		const keyIssues = new Map();
		const collect = (iss, side) => {
			let keys;
			if (iss.code === "unrecognized_keys" && !iss.path?.length) {
				unrecIssue ?? (unrecIssue = iss);
				keys = iss.keys;
			} else if (iss.code === "invalid_key" && iss.origin === "record" && iss.path?.length === 1) {
				const k = String(iss.path[0]);
				if (!keyIssues.has(k)) keyIssues.set(k, iss);
				keys = [k];
			} else return false;
			for (const k of keys) {
				if (!unrecKeys.has(k)) unrecKeys.set(k, {});
				unrecKeys.get(k)[side] = true;
			}
			return true;
		};
		for (const iss of left.issues) if (!collect(iss, "l")) result.issues.push(iss);
		for (const iss of right.issues) if (!collect(iss, "r")) result.issues.push(iss);
		const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
		if (bothKeys.length) {
			const aggregated = unrecIssue ? bothKeys.filter((k) => unrecIssue.keys.includes(k)) : [];
			if (aggregated.length) result.issues.push({
				...unrecIssue,
				keys: aggregated
			});
			for (const k of bothKeys) if (!aggregated.includes(k) && keyIssues.has(k)) result.issues.push(keyIssues.get(k));
		}
		const merged = mergeValues(left.value, right.value);
		if (!merged.valid) {
			if (aborted(result)) return result;
			throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
		}
		result.value = merged.data;
		return result;
	}
	function handleOptionalResult(payload, result) {
		payload.value = result.issues.length ? void 0 : result.value;
		return payload;
	}
	function handleDefaultResult(payload, def) {
		if (payload.value === void 0) payload.value = def.defaultValue;
		return payload;
	}
	function handleNonOptionalResult(payload, inst) {
		if (!payload.issues.length && payload.value === void 0) payload.issues.push({
			code: "invalid_type",
			expected: "nonoptional",
			input: payload.value,
			inst
		});
		return payload;
	}
	function handleCatchResult(payload, result, def, ctx) {
		if (!result.issues.length) {
			payload.value = result.value;
			if (result.memo) payload.memo = true;
			return payload;
		}
		payload.value = def.catchValue({
			...result,
			value: payload.value,
			error: { issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config())) },
			input: payload.value
		});
		return payload;
	}
	function handlePipeResult(left, next, ctx) {
		if (left.issues.some((iss) => iss.code !== "unrecognized_keys")) {
			left.aborted = true;
			return left;
		}
		return next._zod.run({
			value: left.value,
			issues: left.issues
		}, ctx);
	}
	function handleReadonlyResult(payload) {
		if (!payload.memo) payload.value = Object.freeze(payload.value);
		return payload;
	}
	function handleRefineResult(result, payload, input, inst) {
		if (!result) {
			const _iss = {
				code: "custom",
				input,
				inst,
				path: [...inst._zod.def.path ?? []],
				continue: !inst._zod.def.abort
			};
			if (inst._zod.def.params) _iss.params = inst._zod.def.params;
			payload.issues.push(issue(_iss));
		}
	}
	var $ZodType, toStandardResult, $ZodString, $ZodStringFormat, $ZodGUID, $ZodUUID, $ZodEmail, asciiTabOrNewline, $ZodURL, $ZodEmoji, $ZodNanoID, $ZodCUID, $ZodCUID2, $ZodULID, $ZodXID, $ZodKSUID, $ZodISODateTime, $ZodISODate, $ZodISOTime, $ZodISODuration, $ZodIPv4, ipv6Alphabet, $ZodIPv6, $ZodCIDRv4, $ZodCIDRv6, base64Charset, $ZodBase64, base64urlCharset, $ZodBase64URL, $ZodE164, $ZodJWT, $ZodNumber, $ZodNumberFormat, $ZodBoolean, $ZodUnknown, $ZodNever, arraySize, $ZodArray, NO_SYMBOL_KEYS, $ZodObject, $ZodObjectJIT, $ZodUnion, $ZodIntersection, $ZodRecord, $ZodEnum, $ZodLiteral, $ZodTransform, $ZodOptional, $ZodExactOptional, $ZodNullable, $ZodDefault, $ZodPrefault, $ZodNonOptional, $ZodCatch, $ZodPipe, $ZodPreprocess, $ZodReadonly, $ZodCustom;
	var init_schemas$1 = __esmMin((() => {
		init_checks$1();
		init_core$1();
		init_doc();
		init_regexes();
		init_util();
		init_versions();
		$ZodType = $constructor("$ZodType", (inst, def) => {
			var _a;
			inst ?? (inst = {});
			inst._zod.def = def;
			inst._zod.bag = inst._zod.bag || {};
			inst._zod.version = version;
			const defChecks = inst._zod.def.checks;
			const checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
			for (const ch of checks) for (const fn of ch._zod.onattach) fn(inst);
			if (checks.length === 0) {
				(_a = inst._zod).deferred ?? (_a.deferred = []);
				inst._zod.deferred?.push(() => {
					inst._zod.run = inst._zod.parse;
				});
			} else {
				const runChecks = (payload, checks, ctx) => {
					if (payload.memo) return payload;
					let isAborted = aborted(payload);
					let asyncResult;
					for (const ch of checks) {
						if (ch._zod.def.when) {
							if (explicitlyAborted(payload)) continue;
							if (!ch._zod.def.when(payload)) continue;
						} else if (isAborted) continue;
						const currLen = payload.issues.length;
						const _ = ch._zod.check(payload);
						if (_ instanceof Promise && ctx?.async === false) throw new $ZodAsyncError();
						if (asyncResult || _ instanceof Promise) asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
							await _;
							if (payload.issues.length === currLen) return;
							attachSchema(payload.issues, currLen, inst);
							if (!isAborted) isAborted = aborted(payload, currLen);
						});
						else {
							if (payload.issues.length === currLen) continue;
							attachSchema(payload.issues, currLen, inst);
							if (!isAborted) isAborted = aborted(payload, currLen);
						}
					}
					if (asyncResult) return asyncResult.then(() => {
						return payload;
					});
					return payload;
				};
				const handleCanaryResult = (canary, payload, ctx) => {
					if (aborted(canary)) {
						canary.aborted = true;
						return canary;
					}
					const checkResult = runChecks(payload, checks, ctx);
					if (checkResult instanceof Promise) {
						if (ctx.async === false) throw new $ZodAsyncError();
						return checkResult.then((checkResult) => inst._zod.parse(checkResult, ctx));
					}
					return inst._zod.parse(checkResult, ctx);
				};
				inst._zod.run = (payload, ctx) => {
					if (ctx.skipChecks) return inst._zod.parse(payload, ctx);
					if (ctx.direction === "backward") {
						const canary = inst._zod.parse({
							value: payload.value,
							issues: []
						}, {
							...ctx,
							skipChecks: true
						});
						if (canary instanceof Promise) return canary.then((canary) => {
							return handleCanaryResult(canary, payload, ctx);
						});
						return handleCanaryResult(canary, payload, ctx);
					}
					const result = inst._zod.parse(payload, ctx);
					if (result instanceof Promise) {
						if (ctx.async === false) throw new $ZodAsyncError();
						return result.then((result) => runChecks(result, checks, ctx));
					}
					return runChecks(result, checks, ctx);
				};
			}
		}, {
			get "~standard"() {
				return hide(this, "~standard", standardProps(this));
			},
			set "~standard"(value) {
				own$1(this, "~standard", value);
			}
		});
		toStandardResult = (r, ctx) => r.issues.length ? { issues: r.issues.map((iss) => finalizeIssue(iss, ctx, config())) } : { value: r.value };
		$ZodString = $constructor("$ZodString", (inst, def) => {
			$ZodType.init(inst, def);
			inst._zod.pattern = def.pattern ?? anyString;
			inst._zod.parse = (payload, _) => {
				if (def.coerce) try {
					payload.value = String(payload.value);
				} catch (_) {}
				if (typeof payload.value === "string") return payload;
				payload.issues.push({
					expected: "string",
					code: "invalid_type",
					input: payload.value,
					inst
				});
				return payload;
			};
		});
		$ZodStringFormat = $constructor("$ZodStringFormat", (inst, def) => {
			$ZodCheckStringFormat.init(inst, def);
			$ZodString.init(inst, def);
		});
		$ZodGUID = $constructor("$ZodGUID", (inst, def) => {
			def.pattern ?? (def.pattern = guid);
			$ZodStringFormat.init(inst, def);
		});
		$ZodUUID = $constructor("$ZodUUID", (inst, def) => {
			if (def.version) {
				const v = {
					v1: 1,
					v2: 2,
					v3: 3,
					v4: 4,
					v5: 5,
					v6: 6,
					v7: 7,
					v8: 8
				}[def.version];
				if (v === void 0) throw new Error(`Invalid UUID version: "${def.version}"`);
				def.pattern ?? (def.pattern = uuid(v));
			} else def.pattern ?? (def.pattern = uuid());
			$ZodStringFormat.init(inst, def);
		});
		$ZodEmail = $constructor("$ZodEmail", (inst, def) => {
			def.pattern ?? (def.pattern = email);
			$ZodStringFormat.init(inst, def);
		});
		asciiTabOrNewline = /[\t\n\r]/g;
		$ZodURL = $constructor("$ZodURL", (inst, def) => {
			$ZodStringFormat.init(inst, def);
			inst._zod.check = (payload) => {
				try {
					const trimmed = payload.value.trim();
					const url = validateURL(trimmed, def);
					if (url === 1) {
						payload.issues.push({
							code: "invalid_format",
							format: "url",
							note: "Invalid URL format",
							input: payload.value,
							inst,
							continue: !def.abort
						});
						return;
					}
					if (url === 2) {
						payload.issues.push({
							code: "invalid_format",
							format: "url",
							input: payload.value,
							inst,
							continue: !def.abort
						});
						return;
					}
					if (url === true) {
						payload.value = stripTabAndNewline(trimmed);
						return;
					}
					if (def.hostname && !urlHostnameOk(url, def.hostname)) payload.issues.push({
						code: "invalid_format",
						format: "url",
						note: "Invalid hostname",
						pattern: def.hostname.source,
						input: payload.value,
						inst,
						continue: !def.abort
					});
					if (def.protocol && !urlProtocolOk(url, def.protocol)) payload.issues.push({
						code: "invalid_format",
						format: "url",
						note: "Invalid protocol",
						pattern: def.protocol.source,
						input: payload.value,
						inst,
						continue: !def.abort
					});
					payload.value = def.normalize ? url.href : stripTabAndNewline(trimmed);
					return;
				} catch (_) {
					payload.issues.push({
						code: "invalid_format",
						format: "url",
						input: payload.value,
						inst,
						continue: !def.abort
					});
				}
			};
		});
		$ZodEmoji = $constructor("$ZodEmoji", (inst, def) => {
			def.pattern ?? (def.pattern = emoji());
			$ZodStringFormat.init(inst, def);
		});
		$ZodNanoID = $constructor("$ZodNanoID", (inst, def) => {
			if (def.length !== void 0 && (!Number.isInteger(def.length) || def.length < 1)) throw new Error(`Invalid nanoid length: ${def.length}`);
			def.pattern ?? (def.pattern = def.length === void 0 ? nanoid : nanoidOfLength(def.length));
			$ZodStringFormat.init(inst, def);
		});
		$ZodCUID = $constructor("$ZodCUID", (inst, def) => {
			def.pattern ?? (def.pattern = cuid);
			$ZodStringFormat.init(inst, def);
		});
		$ZodCUID2 = $constructor("$ZodCUID2", (inst, def) => {
			def.pattern ?? (def.pattern = cuid2);
			$ZodStringFormat.init(inst, def);
		});
		$ZodULID = $constructor("$ZodULID", (inst, def) => {
			def.pattern ?? (def.pattern = ulid);
			$ZodStringFormat.init(inst, def);
		});
		$ZodXID = $constructor("$ZodXID", (inst, def) => {
			def.pattern ?? (def.pattern = xid);
			$ZodStringFormat.init(inst, def);
		});
		$ZodKSUID = $constructor("$ZodKSUID", (inst, def) => {
			def.pattern ?? (def.pattern = ksuid);
			$ZodStringFormat.init(inst, def);
		});
		$ZodISODateTime = $constructor("$ZodISODateTime", (inst, def) => {
			def.pattern ?? (def.pattern = datetime(def));
			$ZodStringFormat.init(inst, def);
		});
		$ZodISODate = $constructor("$ZodISODate", (inst, def) => {
			def.pattern ?? (def.pattern = date);
			$ZodStringFormat.init(inst, def);
		});
		$ZodISOTime = $constructor("$ZodISOTime", (inst, def) => {
			def.pattern ?? (def.pattern = time(def));
			$ZodStringFormat.init(inst, def);
		});
		$ZodISODuration = $constructor("$ZodISODuration", (inst, def) => {
			def.pattern ?? (def.pattern = duration);
			$ZodStringFormat.init(inst, def);
		});
		$ZodIPv4 = $constructor("$ZodIPv4", (inst, def) => {
			def.pattern ?? (def.pattern = ipv4);
			$ZodStringFormat.init(inst, def);
		});
		ipv6Alphabet = /^[0-9a-fA-F:.]+$/;
		$ZodIPv6 = $constructor("$ZodIPv6", (inst, def) => {
			def.pattern ?? (def.pattern = ipv6);
			$ZodStringFormat.init(inst, def);
			inst._zod.check = (payload) => {
				if (!isValidIPv6(payload.value)) payload.issues.push({
					code: "invalid_format",
					format: "ipv6",
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodCIDRv4 = $constructor("$ZodCIDRv4", (inst, def) => {
			def.pattern ?? (def.pattern = cidrv4);
			$ZodStringFormat.init(inst, def);
		});
		$ZodCIDRv6 = $constructor("$ZodCIDRv6", (inst, def) => {
			def.pattern ?? (def.pattern = cidrv6);
			$ZodStringFormat.init(inst, def);
			inst._zod.check = (payload) => {
				if (!isValidCIDRv6(payload.value)) payload.issues.push({
					code: "invalid_format",
					format: "cidrv6",
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		base64Charset = /^[0-9a-zA-Z+/]*={0,2}$/;
		$ZodBase64 = $constructor("$ZodBase64", (inst, def) => {
			def.pattern ?? (def.pattern = base64Charset);
			$ZodStringFormat.init(inst, def);
			inst._zod.check = (payload) => {
				if (isValidBase64(payload.value)) return;
				payload.issues.push({
					code: "invalid_format",
					format: "base64",
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		base64urlCharset = /^[A-Za-z0-9_-]*$/;
		$ZodBase64URL = $constructor("$ZodBase64URL", (inst, def) => {
			def.pattern ?? (def.pattern = base64urlCharset);
			$ZodStringFormat.init(inst, def);
			inst._zod.check = (payload) => {
				if (isValidBase64URL(payload.value)) return;
				payload.issues.push({
					code: "invalid_format",
					format: "base64url",
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodE164 = $constructor("$ZodE164", (inst, def) => {
			def.pattern ?? (def.pattern = e164);
			$ZodStringFormat.init(inst, def);
		});
		$ZodJWT = $constructor("$ZodJWT", (inst, def) => {
			$ZodStringFormat.init(inst, def);
			inst._zod.check = (payload) => {
				if (isValidJWT(payload.value, def.alg)) return;
				payload.issues.push({
					code: "invalid_format",
					format: "jwt",
					input: payload.value,
					inst,
					continue: !def.abort
				});
			};
		});
		$ZodNumber = $constructor("$ZodNumber", (inst, def) => {
			$ZodType.init(inst, def);
			inst._zod.pattern = number$1;
			inst._zod.parse = (payload, _ctx) => {
				if (def.coerce) try {
					payload.value = Number(payload.value);
				} catch (_) {}
				const input = payload.value;
				if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) return payload;
				const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
				payload.issues.push({
					expected: "number",
					code: "invalid_type",
					input,
					inst,
					...received ? { received } : {}
				});
				return payload;
			};
		});
		$ZodNumberFormat = $constructor("$ZodNumberFormat", (inst, def) => {
			$ZodCheckNumberFormat.init(inst, def);
			$ZodNumber.init(inst, def);
		});
		$ZodBoolean = $constructor("$ZodBoolean", (inst, def) => {
			$ZodType.init(inst, def);
			inst._zod.pattern = boolean$1;
			inst._zod.parse = (payload, _ctx) => {
				if (def.coerce) try {
					payload.value = Boolean(payload.value);
				} catch (_) {}
				const input = payload.value;
				if (typeof input === "boolean") return payload;
				payload.issues.push({
					expected: "boolean",
					code: "invalid_type",
					input,
					inst
				});
				return payload;
			};
		});
		$ZodUnknown = $constructor("$ZodUnknown", (inst, def) => {
			$ZodType.init(inst, def);
			inst._zod.parse = (payload) => payload;
		});
		$ZodNever = $constructor("$ZodNever", (inst, def) => {
			$ZodType.init(inst, def);
			inst._zod.parse = (payload, _ctx) => {
				payload.issues.push({
					expected: "never",
					code: "invalid_type",
					input: payload.value,
					inst
				});
				return payload;
			};
		});
		arraySize = (input) => Array.isArray(input) ? input.length : -1;
		$ZodArray = $constructor("$ZodArray", (inst, def) => {
			$ZodType.init(inst, def);
			const memo = globalConfig.memoizer;
			memo?.attach(inst);
			inst._zod.parse = (payload, ctx) => {
				const input = payload.value;
				if (!Array.isArray(input)) {
					payload.issues.push({
						expected: "array",
						code: "invalid_type",
						input,
						inst
					});
					return payload;
				}
				payload.value = memo ? memo.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
				const proms = [];
				const abortEarly = ctx?.abortEarly;
				for (let i = 0; i < input.length; i++) {
					const item = input[i];
					const result = def.element._zod.run({
						value: item,
						issues: []
					}, ctx);
					if (result instanceof Promise) proms.push(result.then((result) => handleArrayResult(result, payload, i)));
					else {
						handleArrayResult(result, payload, i);
						if (abortEarly && result.issues.length !== 0 && aborted(result)) break;
					}
				}
				if (proms.length) return Promise.all(proms).then(() => payload);
				return payload;
			};
			capSize(inst, arraySize);
		});
		NO_SYMBOL_KEYS = [];
		$ZodObject = $constructor("$ZodObject", (inst, def) => {
			$ZodType.init(inst, def);
			const desc = Object.getOwnPropertyDescriptor(def, "shape");
			const sh = desc?.get ? desc.get.raw : def.shape ?? {};
			if (sh) {
				const get = () => {
					const newSh = { ...sh };
					Object.defineProperty(def, "shape", { value: newSh });
					get.raw = newSh;
					return newSh;
				};
				get.raw = sh;
				Object.defineProperty(def, "shape", { get });
			}
			const _normalized = cached(() => normalizeDef(def));
			defineLazyInternal(inst, "propValues", (zod) => {
				const shape = zod.def.shape;
				const propValues = {};
				for (const key in shape) {
					const field = shape[key]._zod;
					if (field.values) {
						if (!Object.prototype.hasOwnProperty.call(propValues, key)) assignProp(propValues, key, new Set());
						for (const v of field.values) propValues[key].add(v);
						if (field.optin !== void 0) propValues[key].add(void 0);
					}
				}
				return propValues;
			});
			const isObject$2 = isObject;
			const catchall = def.catchall;
			let value;
			const memo = globalConfig.memoizer;
			memo?.attach(inst);
			inst._zod.parse = (payload, ctx) => {
				value ?? (value = _normalized.value);
				const input = payload.value;
				if (!isObject$2(input)) {
					payload.issues.push({
						expected: "object",
						code: "invalid_type",
						input,
						inst
					});
					return payload;
				}
				payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
				const proms = [];
				const shape = value.shape;
				const abortEarly = ctx?.abortEarly;
				let seen = payload.issues.length;
				for (const key of value.allKeys) {
					if (abortEarly && payload.issues.length !== seen) {
						if (aborted(payload, seen)) break;
						seen = payload.issues.length;
					}
					if (key === "__proto__") continue;
					const el = shape[key];
					const optin = el._zod.optin;
					const optout = el._zod.optout;
					const r = el._zod.run({
						value: input[key],
						issues: []
					}, ctx);
					if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
					else handlePropertyResult(r, payload, key, input, optin, optout);
				}
				if (!catchall) return proms.length ? Promise.all(proms).then(() => payload) : payload;
				return handleCatchall(proms, input, payload, ctx, _normalized.value, inst, abortEarly === true);
			};
		});
		$ZodObjectJIT = $constructor("$ZodObjectJIT", (inst, def) => {
			$ZodObject.init(inst, def);
			const superParse = inst._zod.parse;
			const _normalized = cached(() => normalizeDef(def));
			const memo = globalConfig.memoizer;
			const generateFastpass = (shape) => {
				const normalized = _normalized.value;
				const syms = normalized.symbolKeys;
				const doc = new Doc(["payload", "ctx"], {
					shape,
					inst,
					memo,
					syms
				});
				const parseStr = (k) => `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
				const prefixStr = (id, k) => `
          let ${id}_ab = false;
          for (let i = 0; i < ${id}.issues.length; i++) {
            const iss = ${id}.issues[i];
            iss.path = iss.path ? [${k}, ...iss.path] : [${k}];
            payload.issues.push(iss);
            if (iss.continue !== true) ${id}_ab = true;
          }
          if (${id}_ab && ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }`;
				doc.write(`const input = payload.value;`);
				const ids = Object.create(null);
				let counter = 0;
				for (const key of normalized.allKeys) ids[key] = `key_${counter++}`;
				doc.write(memo ? `const newResult = memo.alloc(inst, payload, {}, ctx);` : `const newResult = {};`);
				for (const key of normalized.allKeys) {
					if (key === "__proto__") continue;
					const id = ids[key];
					const k = typeof key === "symbol" ? `syms[${syms.indexOf(key)}]` : esc(key);
					const isPresent = `${k} in input`;
					const schema = shape[key];
					const optin = schema?._zod?.optin;
					const isOptionalIn = optin !== void 0;
					const isOptionalOut = schema?._zod?.optout === "optional";
					doc.write(`const ${id} = ${parseStr(k)};`);
					if (isOptionalIn && isOptionalOut) {
						const assign = optin === "optional" ? `${id}_present` : `${id}.value !== undefined || ${id}_present`;
						doc.write(`
        const ${id}_present = ${isPresent};
        if (!${id}.issues.length || ${id}_present) {
          if (${id}.issues.length) {${prefixStr(id, k)}
          }

          if (${assign}) {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
					} else if (!isOptionalIn) doc.write(`
        const ${id}_present = ${isPresent};
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
          if (ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }
        }

        if (${id}_present) {
          newResult[${k}] = ${id}.value;
        }

      `);
					else {
						doc.write(`
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
      `);
						if (optin === "defaulted") doc.write(`newResult[${k}] = ${id}.value;`);
						else doc.write(`
        if (${id}.value !== undefined || ${isPresent}) {
          newResult[${k}] = ${id}.value;
        }
      `);
					}
				}
				doc.write(`payload.value = newResult;`);
				doc.write(`return payload;`);
				return doc.compile();
			};
			let fastpass;
			const isObject$1 = isObject;
			const jit = !globalConfig.jitless;
			const fastEnabled = jit && allowsEval.value;
			const catchall = def.catchall;
			let value;
			inst._zod.parse = (payload, ctx) => {
				value ?? (value = _normalized.value);
				const input = payload.value;
				if (!isObject$1(input)) {
					payload.issues.push({
						expected: "object",
						code: "invalid_type",
						input,
						inst
					});
					return payload;
				}
				if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
					if (!fastpass) fastpass = generateFastpass(def.shape);
					payload = fastpass(payload, ctx);
					if (!catchall) return payload;
					return handleCatchall([], input, payload, ctx, value, inst, ctx?.abortEarly === true);
				}
				return superParse(payload, ctx);
			};
		});
		$ZodUnion = $constructor("$ZodUnion", (inst, def) => {
			$ZodType.init(inst, def);
			defineLazyInternal(inst, "optin", (zod) => zod.def.options.some((o) => o._zod.optin === "defaulted") ? "defaulted" : zod.def.options.some((o) => o._zod.optin !== void 0) ? "optional" : void 0);
			defineLazyInternal(inst, "optout", (zod) => zod.def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
			defineLazyInternal(inst, "values", (zod) => {
				if (zod.def.options.every((o) => o._zod.values)) return new Set(zod.def.options.flatMap((option) => Array.from(option._zod.values)));
			});
			defineLazyInternal(inst, "pattern", (zod) => {
				if (zod.def.options.every((o) => o._zod.pattern)) {
					const patterns = zod.def.options.map((o) => o._zod.pattern);
					return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
				}
			});
			const first = def.options.length === 1 ? def.options[0]._zod.run : null;
			inst._zod.parse = (payload, ctx) => {
				if (first) return first(payload, ctx);
				let async = false;
				const results = [];
				for (const option of def.options) {
					const result = option._zod.run({
						value: payload.value,
						issues: []
					}, ctx);
					if (result instanceof Promise) {
						results.push(result);
						async = true;
					} else {
						if (result.issues.length === 0) return result;
						results.push(result);
					}
				}
				if (!async) return handleUnionResults(results, payload, inst, ctx);
				return Promise.all(results).then((results) => {
					return handleUnionResults(results, payload, inst, ctx);
				});
			};
		});
		$ZodIntersection = $constructor("$ZodIntersection", (inst, def) => {
			$ZodType.init(inst, def);
			inst._zod.parse = (payload, ctx) => {
				const input = payload.value;
				const left = def.left._zod.run({
					value: input,
					issues: []
				}, ctx);
				const right = def.right._zod.run({
					value: input,
					issues: []
				}, ctx);
				if (left instanceof Promise || right instanceof Promise) return Promise.all([left, right]).then(([left, right]) => {
					return handleIntersectionResults(payload, left, right);
				});
				return handleIntersectionResults(payload, left, right);
			};
		});
		$ZodRecord = $constructor("$ZodRecord", (inst, def) => {
			$ZodType.init(inst, def);
			const memo = globalConfig.memoizer;
			memo?.attach(inst);
			inst._zod.parse = (payload, ctx) => {
				const input = payload.value;
				if (!isPlainObject(input)) {
					payload.issues.push({
						expected: "record",
						code: "invalid_type",
						input,
						inst
					});
					return payload;
				}
				const proms = [];
				const values = def.keyType._zod.values;
				if (values && !def.partial) {
					payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
					const recordKeys = new Set();
					for (const key of values) if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
						recordKeys.add(typeof key === "number" ? key.toString() : key);
						if (key === "__proto__") continue;
						const keyResult = def.keyType._zod.run({
							value: key,
							issues: []
						}, ctx);
						if (keyResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
						if (keyResult.issues.length) {
							payload.issues.push({
								code: "invalid_key",
								origin: "record",
								issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
								input: key,
								path: [key],
								inst
							});
							continue;
						}
						const outKey = keyResult.value;
						if (outKey === "__proto__") continue;
						const result = def.valueType._zod.run({
							value: input[key],
							issues: []
						}, ctx);
						if (result instanceof Promise) proms.push(result.then((result) => {
							if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
							payload.value[outKey] = result.value;
						}));
						else {
							if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
							payload.value[outKey] = result.value;
						}
					}
					let unrecognized;
					for (const key in input) if (!recordKeys.has(key)) {
						if (def.mode === "loose") {
							if (key === "__proto__") continue;
							payload.value[key] = input[key];
						} else {
							unrecognized = unrecognized ?? [];
							unrecognized.push(key);
						}
					}
					if (unrecognized && unrecognized.length > 0) payload.issues.push({
						code: "unrecognized_keys",
						input,
						inst,
						keys: unrecognized,
						continue: true
					});
				} else {
					payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
					let unrecognized;
					for (const key of Reflect.ownKeys(input)) {
						if (key === "__proto__") continue;
						if (!Object.prototype.propertyIsEnumerable.call(input, key)) continue;
						let keyResult = def.keyType._zod.run({
							value: key,
							issues: []
						}, ctx);
						if (keyResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
						if (typeof key === "string" && number$1.test(key) && keyResult.issues.length) {
							const retryResult = def.keyType._zod.run({
								value: Number(key),
								issues: []
							}, ctx);
							if (retryResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
							if (retryResult.issues.length === 0) keyResult = retryResult;
						}
						if (keyResult.issues.length) {
							if (def.mode === "loose") payload.value[key] = input[key];
							else if (values) {
								unrecognized = unrecognized ?? [];
								unrecognized.push(key);
							} else payload.issues.push({
								code: "invalid_key",
								origin: "record",
								issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
								input: key,
								path: [key],
								inst
							});
							continue;
						}
						const outKey = keyResult.value;
						if (outKey === "__proto__") continue;
						const result = def.valueType._zod.run({
							value: input[key],
							issues: []
						}, ctx);
						if (result instanceof Promise) proms.push(result.then((result) => {
							if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
							payload.value[outKey] = result.value;
						}));
						else {
							if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
							payload.value[outKey] = result.value;
						}
					}
					if (unrecognized && unrecognized.length > 0) payload.issues.push({
						code: "unrecognized_keys",
						input,
						inst,
						keys: unrecognized,
						continue: true
					});
				}
				if (proms.length) return Promise.all(proms).then(() => payload);
				return payload;
			};
		});
		$ZodEnum = $constructor("$ZodEnum", (inst, def) => {
			$ZodType.init(inst, def);
			const values = getEnumValues(def.entries);
			const valuesSet = new Set(values);
			inst._zod.values = valuesSet;
			defineLazyInternal(inst, "pattern", (zod) => {
				const patternValues = getEnumValues(zod.def.entries).filter((k) => propertyKeyTypes.has(typeof k));
				return new RegExp(patternValues.length ? `^(${patternValues.map((o) => escapeRegex(o.toString())).join("|")})$` : "^[^\\s\\S]$");
			});
			inst._zod.parse = (payload, _ctx) => {
				const input = payload.value;
				if (valuesSet.has(input)) return payload;
				payload.issues.push({
					code: "invalid_value",
					values,
					input,
					inst
				});
				return payload;
			};
		});
		$ZodLiteral = $constructor("$ZodLiteral", (inst, def) => {
			$ZodType.init(inst, def);
			const values = new Set(def.values);
			inst._zod.values = values;
			defineLazyInternal(inst, "pattern", (zod) => {
				const vals = zod.def.values;
				return new RegExp(vals.length ? `^(${vals.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$` : "^[^\\s\\S]$");
			});
			inst._zod.parse = (payload, _ctx) => {
				const input = payload.value;
				if (values.has(input)) return payload;
				payload.issues.push({
					code: "invalid_value",
					values: def.values,
					input,
					inst
				});
				return payload;
			};
		});
		$ZodTransform = $constructor("$ZodTransform", (inst, def) => {
			$ZodType.init(inst, def);
			inst._zod.optin = "optional";
			globalConfig.memoizer?.guard(inst);
			inst._zod.parse = (payload, ctx) => {
				if (ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
				const _out = def.transform(payload.value, payload);
				if (ctx.async) return (_out instanceof Promise ? _out : Promise.resolve(_out)).then((output) => {
					payload.value = output;
					return payload;
				});
				if (_out instanceof Promise) throw new $ZodAsyncError();
				payload.value = _out;
				return payload;
			};
		});
		$ZodOptional = $constructor("$ZodOptional", (inst, def) => {
			$ZodType.init(inst, def);
			defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
			inst._zod.optout = "optional";
			defineLazyInternal(inst, "values", (zod) => {
				const values = zod.def.innerType._zod.values;
				return values ? new Set([...values, void 0]) : void 0;
			});
			defineLazyInternal(inst, "pattern", (zod) => {
				const pattern = zod.def.innerType._zod.pattern;
				return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
			});
			inst._zod.parse = (payload, ctx) => {
				if (payload.value === void 0) {
					if (def.innerType._zod.optin !== "defaulted") return payload;
					const result = def.innerType._zod.run({
						value: payload.value,
						issues: []
					}, ctx);
					if (result instanceof Promise) return result.then((result) => handleOptionalResult(payload, result));
					return handleOptionalResult(payload, result);
				}
				return def.innerType._zod.run(payload, ctx);
			};
		});
		$ZodExactOptional = $constructor("$ZodExactOptional", (inst, def) => {
			$ZodOptional.init(inst, def);
			defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
			defineLazyInternal(inst, "pattern", (zod) => zod.def.innerType._zod.pattern);
			inst._zod.parse = (payload, ctx) => {
				return def.innerType._zod.run(payload, ctx);
			};
		});
		$ZodNullable = $constructor("$ZodNullable", (inst, def) => {
			$ZodType.init(inst, def);
			defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin);
			defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
			defineLazyInternal(inst, "pattern", (zod) => {
				const pattern = zod.def.innerType._zod.pattern;
				return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
			});
			defineLazyInternal(inst, "values", (zod) => {
				return zod.def.innerType._zod.values ? new Set([...zod.def.innerType._zod.values, null]) : void 0;
			});
			inst._zod.parse = (payload, ctx) => {
				if (payload.value === null) return payload;
				return def.innerType._zod.run(payload, ctx);
			};
		});
		$ZodDefault = $constructor("$ZodDefault", (inst, def) => {
			$ZodType.init(inst, def);
			inst._zod.optin = "defaulted";
			defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
			inst._zod.parse = (payload, ctx) => {
				if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
				if (payload.value === void 0) {
					payload.value = def.defaultValue;
					return payload;
				}
				const result = def.innerType._zod.run(payload, ctx);
				if (result instanceof Promise) return result.then((result) => handleDefaultResult(result, def));
				return handleDefaultResult(result, def);
			};
		});
		$ZodPrefault = $constructor("$ZodPrefault", (inst, def) => {
			$ZodType.init(inst, def);
			inst._zod.optin = "defaulted";
			defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
			inst._zod.parse = (payload, ctx) => {
				if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
				if (payload.value === void 0) payload.value = def.defaultValue;
				return def.innerType._zod.run(payload, ctx);
			};
		});
		$ZodNonOptional = $constructor("$ZodNonOptional", (inst, def) => {
			$ZodType.init(inst, def);
			defineLazyInternal(inst, "values", (zod) => {
				const v = zod.def.innerType._zod.values;
				return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
			});
			inst._zod.parse = (payload, ctx) => {
				const result = def.innerType._zod.run(payload, ctx);
				if (result instanceof Promise) return result.then((result) => handleNonOptionalResult(result, inst));
				return handleNonOptionalResult(result, inst);
			};
		});
		$ZodCatch = $constructor("$ZodCatch", (inst, def) => {
			$ZodType.init(inst, def);
			defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
			defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
			defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
			inst._zod.parse = (payload, ctx) => {
				if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
				const result = def.innerType._zod.run({
					value: payload.value,
					issues: []
				}, ctx);
				if (result instanceof Promise) return result.then((result) => handleCatchResult(payload, result, def, ctx));
				return handleCatchResult(payload, result, def, ctx);
			};
		});
		$ZodPipe = $constructor("$ZodPipe", (inst, def) => {
			$ZodType.init(inst, def);
			defineLazyInternal(inst, "values", (zod) => zod.def.in._zod.values);
			defineLazyInternal(inst, "optin", (zod) => zod.def.in._zod.optin);
			defineLazyInternal(inst, "optout", (zod) => zod.def.out._zod.optout);
			defineLazyInternal(inst, "propValues", (zod) => zod.def.in._zod.propValues);
			inst._zod.parse = (payload, ctx) => {
				if (ctx.direction === "backward") {
					const right = def.out._zod.run(payload, ctx);
					if (right instanceof Promise) return right.then((right) => handlePipeResult(right, def.in, ctx));
					return handlePipeResult(right, def.in, ctx);
				}
				const left = def.in._zod.run(payload, ctx);
				if (left instanceof Promise) return left.then((left) => handlePipeResult(left, def.out, ctx));
				return handlePipeResult(left, def.out, ctx);
			};
		});
		$ZodPreprocess = $constructor("$ZodPreprocess", (inst, def) => {
			$ZodPipe.init(inst, def);
		});
		$ZodReadonly = $constructor("$ZodReadonly", (inst, def) => {
			$ZodType.init(inst, def);
			defineLazyInternal(inst, "propValues", (zod) => zod.def.innerType._zod.propValues);
			defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
			defineLazyInternal(inst, "optin", (zod) => zod.def.innerType?._zod?.optin);
			defineLazyInternal(inst, "optout", (zod) => zod.def.innerType?._zod?.optout);
			inst._zod.parse = (payload, ctx) => {
				if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
				const result = def.innerType._zod.run(payload, ctx);
				if (result instanceof Promise) return result.then(handleReadonlyResult);
				return handleReadonlyResult(result);
			};
		});
		$ZodCustom = $constructor("$ZodCustom", (inst, def) => {
			$ZodCheck.init(inst, def);
			$ZodType.init(inst, def);
			inst._zod.parse = (payload, _) => {
				return payload;
			};
			inst._zod.check = (payload) => {
				const input = payload.value;
				const r = def.fn(input);
				if (r instanceof Promise) return r.then((r) => handleRefineResult(r, payload, input, inst));
				handleRefineResult(r, payload, input, inst);
			};
		});
	}));
	function isRef(value) {
		return value !== null && typeof value === "object";
	}
	function cloneIssues(issues) {
		return issues.map((iss) => iss.path ? {
			...iss,
			path: iss.path.slice()
		} : { ...iss });
	}
	function isRecursive(inst, stack, resolve) {
		const cached = recursive.get(inst);
		if (cached !== void 0) return cached ? PROVEN : NONE;
		if (stack.has(inst)) return PROVEN;
		stack.add(inst);
		let result = NONE;
		const check = (child) => {
			if (result !== PROVEN && child?._zod) {
				const answer = isRecursive(child, stack, resolve);
				if (answer > result) result = answer;
			}
		};
		const shape = (sh, spread) => {
			let answer = NONE;
			for (const key of Reflect.ownKeys(sh)) {
				const desc = Object.getOwnPropertyDescriptor(sh, key);
				if (spread && !desc.enumerable) continue;
				const child = desc.get ? ASSUMED : desc.value?._zod ? isRecursive(desc.value, stack, resolve) : NONE;
				if (child > answer) answer = child;
			}
			return answer;
		};
		const merge = (answer) => {
			if (answer > result) result = answer;
		};
		const def = inst._zod.def;
		switch (def.type) {
			case "object": {
				const raw = rawShape(def);
				merge(raw ? shape(raw, true) : ASSUMED);
				check(def.catchall);
				break;
			}
			case "array":
				check(def.element);
				break;
			case "tuple":
				for (const el of def.items) check(el);
				check(def.rest);
				break;
			case "record":
			case "map":
				check(def.keyType);
				check(def.valueType);
				break;
			case "set":
				check(def.valueType);
				break;
			case "union":
				for (const el of def.options) check(el);
				break;
			case "intersection":
				check(def.left);
				check(def.right);
				break;
			case "optional":
			case "nullable":
			case "default":
			case "prefault":
			case "catch":
			case "readonly":
			case "nonoptional":
			case "promise":
			case "success":
				check(def.innerType);
				break;
			case "pipe":
				check(def.in);
				check(def.out);
				break;
			case "function":
				check(def.input);
				check(def.output);
				break;
			case "lazy": {
				const inner = def._cachedInner ?? (resolve ? inst._zod.innerType : void 0);
				merge(inner ? isRecursive(inner, stack, false) : ASSUMED);
				break;
			}
			case "template_literal":
			case "string":
			case "number":
			case "int":
			case "boolean":
			case "bigint":
			case "symbol":
			case "undefined":
			case "null":
			case "void":
			case "never":
			case "any":
			case "unknown":
			case "date":
			case "nan":
			case "enum":
			case "literal":
			case "file":
			case "transform":
			case "custom": break;
			default: for (const key in def) {
				const desc = Object.getOwnPropertyDescriptor(def, key);
				if (!desc || desc.get) continue;
				const value = desc.value;
				if (!value || typeof value !== "object") continue;
				if (value._zod) check(value);
				else if (Array.isArray(value)) for (const el of value) check(el);
			}
		}
		stack.delete(inst);
		return settle(inst, result);
	}
	function settle(inst, answer) {
		if (answer !== ASSUMED) recursive.set(inst, answer === PROVEN);
		return answer;
	}
	function bucketFor(state, inst) {
		let bucket = state.buckets.get(inst);
		if (!bucket) {
			bucket = new WeakMap();
			state.buckets.set(inst, bucket);
		}
		return bucket;
	}
	function memoizer() {
		return memo;
	}
	function isBackEdge(ctx, value) {
		const backEdges = ctx[STATE]?.backEdges;
		return backEdges !== void 0 && isRef(value) && backEdges.has(value);
	}
	var $ZodCyclicError, STATE, NO_ISSUES, recursive, NONE, ASSUMED, PROVEN, handoff, open, memo;
	var init_memoizer = __esmMin((() => {
		init_util();
		$ZodCyclicError = class extends Error {
			constructor() {
				super(`Cannot parse a reference cycle that closes through a transform`);
				this.name = "ZodCyclicError";
			}
		};
		STATE = "~memo";
		NO_ISSUES = [];
		recursive = new WeakMap();
		NONE = 0;
		ASSUMED = 1;
		PROVEN = 2;
		open = [];
		memo = {
			alloc(_inst, payload, empty) {
				const bucket = handoff;
				if (!bucket) return empty;
				handoff = void 0;
				const entry = {
					value: empty,
					issues: null
				};
				bucket.set(payload.value, entry);
				open.push(entry);
				return empty;
			},
			guard(inst) {
				var _a;
				(_a = inst._zod).deferred ?? (_a.deferred = []);
				inst._zod.deferred.push(() => {
					const base = inst._zod.parse;
					const wrapped = (payload, ctx) => {
						if (ctx.direction !== "backward" && isBackEdge(ctx, payload.value)) throw new $ZodCyclicError();
						return base(payload, ctx);
					};
					inst._zod.parse = wrapped;
					if (inst._zod.run === base) inst._zod.run = wrapped;
				});
			},
			attach(inst) {
				var _a;
				let isRecursiveInst;
				let rechecked = false;
				let lastCtx;
				let lastBucket;
				(_a = inst._zod).deferred ?? (_a.deferred = []);
				inst._zod.deferred.push(() => {
					const base = inst._zod.parse;
					const wrapped = (payload, ctx) => {
						if (isRecursiveInst === void 0) {
							const walked = isRecursive(inst, new Set(), false);
							if (walked === NONE) {
								inst._zod.parse = base;
								if (inst._zod.run === wrapped) inst._zod.run = base;
								return base(payload, ctx);
							}
							if (walked === PROVEN || rechecked) isRecursiveInst = true;
							else rechecked = true;
						}
						const input = payload.value;
						if (!isRef(input)) return base(payload, ctx);
						let state = ctx[STATE];
						if (!state) {
							state = {
								buckets: new WeakMap(),
								backEdges: void 0
							};
							ctx[STATE] = state;
						}
						let bucket;
						if (lastCtx === ctx) bucket = lastBucket;
						else {
							bucket = bucketFor(state, inst);
							lastCtx = ctx;
							lastBucket = bucket;
						}
						const hit = bucket.get(input);
						if (hit) {
							payload.value = hit.value;
							if (hit.issues) {
								if (hit.issues.length) payload.issues.push(...cloneIssues(hit.issues));
							} else {
								payload.memo = true;
								state.backEdges ?? (state.backEdges = new WeakSet());
								state.backEdges.add(hit.value);
							}
							return payload;
						}
						handoff = bucket;
						const depth = open.length;
						const result = base(payload, ctx);
						handoff = void 0;
						const entry = open.length > depth ? open.pop() : void 0;
						if (result instanceof Promise) return result.then((r) => {
							if (entry) entry.issues = r.issues.length ? cloneIssues(r.issues) : NO_ISSUES;
							return r;
						});
						if (entry) entry.issues = result.issues.length ? cloneIssues(result.issues) : NO_ISSUES;
						return result;
					};
					inst._zod.parse = wrapped;
					if (inst._zod.run === base) inst._zod.run = wrapped;
				});
			}
		};
	}));
	function en_default() {
		return { localeError: error() };
	}
	var error;
	var init_en = __esmMin((() => {
		init_util();
		error = () => {
			const Sizable = {
				string: {
					unit: "characters",
					verb: "to have"
				},
				file: {
					unit: "bytes",
					verb: "to have"
				},
				array: {
					unit: "items",
					verb: "to have"
				},
				set: {
					unit: "items",
					verb: "to have"
				},
				map: {
					unit: "entries",
					verb: "to have"
				}
			};
			function getSizing(origin) {
				return Sizable[origin] ?? null;
			}
			const FormatDictionary = {
				regex: "input",
				email: "email address",
				url: "URL",
				emoji: "emoji",
				uuid: "UUID",
				uuidv4: "UUIDv4",
				uuidv6: "UUIDv6",
				nanoid: "nanoid",
				guid: "GUID",
				cuid: "cuid",
				cuid2: "cuid2",
				ulid: "ULID",
				xid: "XID",
				ksuid: "KSUID",
				datetime: "ISO datetime",
				date: "ISO date",
				time: "ISO time",
				duration: "ISO duration",
				ipv4: "IPv4 address",
				ipv6: "IPv6 address",
				mac: "MAC address",
				cidrv4: "IPv4 range",
				cidrv6: "IPv6 range",
				base64: "base64-encoded string",
				base64url: "base64url-encoded string",
				json_string: "JSON string",
				e164: "E.164 number",
				currency_code: "currency code",
				credit_card: "credit card number",
				iban: "IBAN",
				jwt: "JWT",
				template_literal: "input"
			};
			const TypeDictionary = { nan: "NaN" };
			function getTypeName(type, input) {
				if (type === "number" && typeof input === "number" && !Number.isFinite(input)) return String(input);
				return TypeDictionary[type] ?? type;
			}
			return (issue) => {
				switch (issue.code) {
					case "invalid_type": return `Invalid input: expected ${getTypeName(issue.expected)}, received ${getTypeName(parsedType(issue.input), issue.input)}`;
					case "invalid_value":
						if (issue.values.length === 1) return `Invalid input: expected ${stringifyPrimitive(issue.values[0])}`;
						return `Invalid option: expected one of ${joinValues(issue.values, "|")}`;
					case "too_big": {
						const adj = issue.exact ? "exactly " : issue.inclusive ? "<=" : "<";
						const sizing = getSizing(issue.origin);
						if (sizing) return `Too big: expected ${issue.origin ?? "value"} to have ${adj}${issue.maximum.toString()} ${sizing.unit ?? "elements"}`;
						return `Too big: expected ${issue.origin ?? "value"} to be ${adj}${issue.maximum.toString()}`;
					}
					case "too_small": {
						const adj = issue.exact ? "exactly " : issue.inclusive ? ">=" : ">";
						const sizing = getSizing(issue.origin);
						if (sizing) return `Too small: expected ${issue.origin} to have ${adj}${issue.minimum.toString()} ${sizing.unit}`;
						return `Too small: expected ${issue.origin} to be ${adj}${issue.minimum.toString()}`;
					}
					case "invalid_format": {
						const _issue = issue;
						if (_issue.format === "starts_with") return `Invalid string: must start with "${_issue.prefix}"`;
						if (_issue.format === "ends_with") return `Invalid string: must end with "${_issue.suffix}"`;
						if (_issue.format === "includes") return `Invalid string: must include "${_issue.includes}"`;
						if (_issue.format === "regex") return `Invalid string: must match pattern ${_issue.pattern}`;
						return `Invalid ${FormatDictionary[_issue.format] ?? issue.format}`;
					}
					case "not_multiple_of": return `Invalid number: must be a multiple of ${issue.divisor}`;
					case "unrecognized_keys": return `Unrecognized key${issue.keys.length > 1 ? "s" : ""}: ${joinValues(issue.keys, ", ")}`;
					case "invalid_key": return `Invalid key in ${issue.origin}`;
					case "invalid_union":
						if (issue.options && Array.isArray(issue.options) && issue.options.length > 0) return `Invalid discriminator value. Expected ${issue.options.map((o) => `'${o}'`).join(" | ")}`;
						if (issue.inclusive === false) return "Invalid input: more than one option matched";
						return "Invalid input";
					case "invalid_element": return `Invalid value in ${issue.origin}`;
					default: return `Invalid input`;
				}
			};
		};
	}));
	function registry() {
		return new $ZodRegistry();
	}
	var _a, $ZodRegistry, globalRegistry;
	var init_registries = __esmMin((() => {
		$ZodRegistry = class {
			constructor() {
				this._map = new WeakMap();
				this._idmap = new Map();
			}
			add(schema, ..._meta) {
				const meta = _meta[0];
				this._map.set(schema, meta);
				if (meta && typeof meta === "object" && "id" in meta) this._idmap.set(meta.id, schema);
				return this;
			}
			clear() {
				this._map = new WeakMap();
				this._idmap = new Map();
				return this;
			}
			remove(schema) {
				const meta = this._map.get(schema);
				if (meta && typeof meta === "object" && "id" in meta) this._idmap.delete(meta.id);
				this._map.delete(schema);
				return this;
			}
			get(schema) {
				const p = schema._zod.parent;
				if (p) {
					const pm = { ...this.get(p) ?? {} };
					delete pm.id;
					const f = {
						...pm,
						...this._map.get(schema)
					};
					return Object.keys(f).length ? f : void 0;
				}
				return this._map.get(schema);
			}
			has(schema) {
				return this._map.has(schema);
			}
		};
		(_a = globalThis).__zod_globalRegistry ?? (_a.__zod_globalRegistry = registry());
		globalRegistry = globalThis.__zod_globalRegistry;
	}));
	var init_compile = __esmMin((() => {}));
	function snapshotChecks(def) {
		if (def.checks) def.checks = [...def.checks];
		return def;
	}
	function _string(Class, params) {
		return new Class(snapshotChecks({
			type: "string",
			...normalizeParams(params)
		}));
	}
	function _email(Class, params) {
		return new Class({
			type: "string",
			format: "email",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _guid(Class, params) {
		return new Class({
			type: "string",
			format: "guid",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _uuid(Class, params) {
		return new Class({
			type: "string",
			format: "uuid",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _uuidv4(Class, params) {
		return new Class({
			type: "string",
			format: "uuid",
			check: "string_format",
			abort: false,
			version: "v4",
			...normalizeParams(params)
		});
	}
	function _uuidv6(Class, params) {
		return new Class({
			type: "string",
			format: "uuid",
			check: "string_format",
			abort: false,
			version: "v6",
			...normalizeParams(params)
		});
	}
	function _uuidv7(Class, params) {
		return new Class({
			type: "string",
			format: "uuid",
			check: "string_format",
			abort: false,
			version: "v7",
			...normalizeParams(params)
		});
	}
	function _url(Class, params) {
		return new Class({
			type: "string",
			format: "url",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _emoji(Class, params) {
		return new Class({
			type: "string",
			format: "emoji",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _nanoid(Class, params) {
		return new Class({
			type: "string",
			format: "nanoid",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _cuid(Class, params) {
		return new Class({
			type: "string",
			format: "cuid",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _cuid2(Class, params) {
		return new Class({
			type: "string",
			format: "cuid2",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _ulid(Class, params) {
		return new Class({
			type: "string",
			format: "ulid",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _xid(Class, params) {
		return new Class({
			type: "string",
			format: "xid",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _ksuid(Class, params) {
		return new Class({
			type: "string",
			format: "ksuid",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _ipv4(Class, params) {
		return new Class({
			type: "string",
			format: "ipv4",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _ipv6(Class, params) {
		return new Class({
			type: "string",
			format: "ipv6",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _cidrv4(Class, params) {
		return new Class({
			type: "string",
			format: "cidrv4",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _cidrv6(Class, params) {
		return new Class({
			type: "string",
			format: "cidrv6",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _base64(Class, params) {
		return new Class({
			type: "string",
			format: "base64",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _base64url(Class, params) {
		return new Class({
			type: "string",
			format: "base64url",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _e164(Class, params) {
		return new Class({
			type: "string",
			format: "e164",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _jwt(Class, params) {
		return new Class({
			type: "string",
			format: "jwt",
			check: "string_format",
			abort: false,
			...normalizeParams(params)
		});
	}
	function _isoDateTime(Class, params) {
		return new Class({
			type: "string",
			format: "datetime",
			check: "string_format",
			offset: false,
			local: false,
			precision: null,
			...normalizeParams(params)
		});
	}
	function _isoDate(Class, params) {
		return new Class({
			type: "string",
			format: "date",
			check: "string_format",
			...normalizeParams(params)
		});
	}
	function _isoTime(Class, params) {
		return new Class({
			type: "string",
			format: "time",
			check: "string_format",
			precision: null,
			...normalizeParams(params)
		});
	}
	function _isoDuration(Class, params) {
		return new Class({
			type: "string",
			format: "duration",
			check: "string_format",
			...normalizeParams(params)
		});
	}
	function _number(Class, params) {
		return new Class(snapshotChecks({
			type: "number",
			checks: [],
			...normalizeParams(params)
		}));
	}
	function _int(Class, params) {
		return new Class({
			type: "number",
			check: "number_format",
			abort: false,
			format: "safeint",
			...normalizeParams(params)
		});
	}
	function _boolean(Class, params) {
		return new Class({
			type: "boolean",
			...normalizeParams(params)
		});
	}
	function _unknown(Class) {
		return new Class({ type: "unknown" });
	}
	function _never(Class, params) {
		return new Class({
			type: "never",
			...normalizeParams(params)
		});
	}
	function _lt(value, params) {
		return new $ZodCheckLessThan({
			check: "less_than",
			...normalizeParams(params),
			value,
			inclusive: false
		});
	}
	function _lte(value, params) {
		return new $ZodCheckLessThan({
			check: "less_than",
			...normalizeParams(params),
			value,
			inclusive: true
		});
	}
	function _gt(value, params) {
		return new $ZodCheckGreaterThan({
			check: "greater_than",
			...normalizeParams(params),
			value,
			inclusive: false
		});
	}
	function _gte(value, params) {
		return new $ZodCheckGreaterThan({
			check: "greater_than",
			...normalizeParams(params),
			value,
			inclusive: true
		});
	}
	function _multipleOf(value, params) {
		return new $ZodCheckMultipleOf({
			check: "multiple_of",
			...normalizeParams(params),
			value
		});
	}
	function _maxLength(maximum, params) {
		return new $ZodCheckMaxLength({
			check: "max_length",
			...normalizeParams(params),
			maximum
		});
	}
	function _minLength(minimum, params) {
		return new $ZodCheckMinLength({
			check: "min_length",
			...normalizeParams(params),
			minimum
		});
	}
	function _length(length, params) {
		return new $ZodCheckLengthEquals({
			check: "length_equals",
			...normalizeParams(params),
			length
		});
	}
	function _regex(pattern, params) {
		return new $ZodCheckRegex({
			check: "string_format",
			format: "regex",
			...normalizeParams(params),
			pattern
		});
	}
	function _lowercase(params) {
		return new $ZodCheckLowerCase({
			check: "string_format",
			format: "lowercase",
			...normalizeParams(params)
		});
	}
	function _uppercase(params) {
		return new $ZodCheckUpperCase({
			check: "string_format",
			format: "uppercase",
			...normalizeParams(params)
		});
	}
	function _includes(includes, params) {
		return new $ZodCheckIncludes({
			check: "string_format",
			format: "includes",
			...normalizeParams(params),
			includes
		});
	}
	function _startsWith(prefix, params) {
		return new $ZodCheckStartsWith({
			check: "string_format",
			format: "starts_with",
			...normalizeParams(params),
			prefix
		});
	}
	function _endsWith(suffix, params) {
		return new $ZodCheckEndsWith({
			check: "string_format",
			format: "ends_with",
			...normalizeParams(params),
			suffix
		});
	}
	function _overwrite(tx) {
		return new $ZodCheckOverwrite({
			check: "overwrite",
			tx
		});
	}
	function _normalize(form) {
		return _overwrite((input) => input.normalize(form));
	}
	function _trim() {
		return _overwrite((input) => input.trim());
	}
	function _toLowerCase() {
		return _overwrite((input) => input.toLowerCase());
	}
	function _toUpperCase() {
		return _overwrite((input) => input.toUpperCase());
	}
	function _slugify() {
		return _overwrite((input) => slugify(input));
	}
	function _array(Class, element, params) {
		return new Class({
			type: "array",
			element,
			...normalizeParams(params)
		});
	}
	function _refine(Class, fn, _params) {
		return new Class({
			type: "custom",
			check: "custom",
			fn,
			...normalizeParams(_params)
		});
	}
	function _superRefine(fn, params) {
		const ch = _check((payload) => {
			payload.addIssue = (issue$2) => {
				if (typeof issue$2 === "string") payload.issues.push(issue(issue$2, payload.value, ch._zod.def));
				else {
					const _issue = issue$2;
					if (_issue.fatal) _issue.continue = false;
					_issue.code ?? (_issue.code = "custom");
					if (!("input" in _issue)) _issue.input = payload.value;
					_issue.inst ?? (_issue.inst = ch);
					_issue.continue ?? (_issue.continue = !ch._zod.def.abort);
					payload.issues.push(issue(_issue));
				}
			};
			return fn(payload.value, payload);
		}, params);
		return ch;
	}
	function _check(fn, params) {
		const ch = new $ZodCheck({
			check: "custom",
			...normalizeParams(params)
		});
		ch._zod.check = fn;
		return ch;
	}
	var init_api = __esmMin((() => {
		init_checks$1();
		init_util();
	}));
	function assignProps(target, ...sources) {
		for (const source of sources) for (const key of Reflect.ownKeys(source)) if (Object.prototype.propertyIsEnumerable.call(source, key)) assignProp(target, key, source[key]);
		return target;
	}
	function initializeContext(params) {
		let target = params?.target ?? "draft-2020-12";
		if (target === "draft-4") target = "draft-04";
		if (target === "draft-7") target = "draft-07";
		return {
			processors: params.processors ?? {},
			metadataRegistry: params?.metadata ?? globalRegistry,
			target,
			unrepresentable: params?.unrepresentable ?? "throw",
			override: params?.override ?? (() => {}),
			io: params?.io ?? "output",
			counter: 0,
			seen: new Map(),
			sharedDefsExtractedFor: void 0,
			sharedEmitDoneFor: void 0,
			cycles: params?.cycles ?? "ref",
			reused: params?.reused ?? "inline",
			intersections: [],
			deferred: [],
			external: params?.external ?? void 0
		};
	}
	function handleUnrepresentable(schema, ctx, json, params, message) {
		const result = typeof ctx.unrepresentable === "function" ? ctx.unrepresentable({
			zodSchema: schema,
			path: params.path,
			message
		}) : ctx.unrepresentable;
		if (result === "any") return false;
		if (result === void 0 || result === "throw") throw new Error(message);
		Object.assign(json, result);
		return true;
	}
	function processSchema(schema, ctx, _params = {
		path: [],
		schemaPath: []
	}) {
		var _a;
		const def = schema._zod.def;
		const seen = ctx.seen.get(schema);
		if (seen) {
			seen.count++;
			if (_params.schemaPath.includes(schema)) seen.cycle = _params.path;
			return seen.schema;
		}
		const result = {
			schema: {},
			count: 1,
			cycle: void 0,
			path: _params.path
		};
		ctx.seen.set(schema, result);
		ctx.sharedDefsExtractedFor = void 0;
		ctx.sharedEmitDoneFor = void 0;
		const overrideSchema = schema._zod.toJSONSchema?.();
		if (overrideSchema) result.schema = overrideSchema;
		else {
			const params = {
				..._params,
				schemaPath: [..._params.schemaPath, schema],
				path: _params.path
			};
			if (schema._zod.processJSONSchema) schema._zod.processJSONSchema(ctx, result.schema, params);
			else {
				const _json = result.schema;
				const processor = ctx.processors[def.type];
				if (!processor) throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
				processor(schema, ctx, _json, params);
			}
			const parent = schema._zod.parent;
			if (parent) {
				if (!result.ref) result.ref = parent;
				processSchema(parent, ctx, params);
				ctx.seen.get(parent).isParent = true;
			}
		}
		const meta = ctx.metadataRegistry.get(schema);
		if (meta) assignProps(result.schema, meta);
		if (ctx.io === "input" && isTransforming(schema)) {
			delete result.schema.examples;
			delete result.schema.default;
		}
		if (ctx.io === "input" && "_prefault" in result.schema) (_a = result.schema).default ?? (_a.default = result.schema._prefault);
		delete result.schema._prefault;
		return ctx.seen.get(schema).schema;
	}
	function encodeJSONPointerSegment(segment) {
		return segment.replace(/~/g, "~0").replace(/\//g, "~1");
	}
	function extractDefs(ctx, schema) {
		const root = ctx.seen.get(schema);
		if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
		if (ctx.external && ctx.sharedDefsExtractedFor === ctx.external) return;
		const idToSchema = new Map();
		for (const entry of ctx.seen.entries()) {
			const id = ctx.metadataRegistry.get(entry[0])?.id;
			if (id) {
				const existing = idToSchema.get(id);
				if (existing && existing !== entry[0]) throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
				idToSchema.set(id, entry[0]);
			}
		}
		const makeURI = (entry) => {
			const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
			if (ctx.external) {
				const externalId = ctx.external.registry.get(entry[0])?.id;
				const uriGenerator = ctx.external.uri ?? ((id) => id);
				if (externalId) return { ref: uriGenerator(externalId) };
				const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
				entry[1].defId = id;
				return {
					defId: id,
					ref: `${uriGenerator("__shared")}#/${defsSegment}/${encodeJSONPointerSegment(id)}`
				};
			}
			const uriPrefix = `#`;
			const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
			if (entry[1] === root && !entry[1].schema.id) return { ref: uriPrefix };
			const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
			return {
				defId,
				ref: defUriPrefix + encodeJSONPointerSegment(defId)
			};
		};
		const extractToDef = (entry) => {
			if (entry[1].schema.$ref) return;
			const seen = entry[1];
			const { ref, defId } = makeURI(entry);
			seen.def = { ...seen.schema };
			if (defId) seen.defId = defId;
			const schema = seen.schema;
			for (const key in schema) delete schema[key];
			schema.$ref = ref;
		};
		if (ctx.cycles === "throw") for (const entry of ctx.seen.entries()) {
			const seen = entry[1];
			if (seen.cycle) throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
		}
		for (const entry of ctx.seen.entries()) {
			const seen = entry[1];
			if (schema === entry[0]) {
				extractToDef(entry);
				continue;
			}
			if (ctx.external) {
				const ext = ctx.external.registry.get(entry[0])?.id;
				if (schema !== entry[0] && ext) {
					extractToDef(entry);
					continue;
				}
			}
			if (ctx.metadataRegistry.get(entry[0])?.id) {
				extractToDef(entry);
				continue;
			}
			if (seen.cycle) {
				extractToDef(entry);
				continue;
			}
			if (seen.count > 1) {
				if (ctx.reused === "ref") extractToDef(entry);
			}
		}
		if (ctx.external) ctx.sharedDefsExtractedFor = ctx.external;
	}
	function compactTypeUnion(schema) {
		const options = schema.anyOf;
		if (!Array.isArray(options) || options.length === 0 || schema.type !== void 0) return;
		const types = [];
		for (const option of options) {
			if (!option || typeof option !== "object") return;
			compactTypeUnion(option);
			const keys = Object.keys(option);
			if (keys.length !== 1 || keys[0] !== "type") return;
			const type = option.type;
			for (const member of Array.isArray(type) ? type : [type]) {
				if (typeof member !== "string") return;
				if (!types.includes(member)) types.push(member);
			}
		}
		delete schema.anyOf;
		schema.type = types.length === 1 ? types[0] : types;
	}
	function undeclaredConstraint(member) {
		const extra = member.additionalProperties;
		if (extra === void 0 || extra === false || typeof extra !== "object" || extra === null) return null;
		return Object.keys(extra).length ? extra : null;
	}
	function foldObjects(members) {
		const objects = [];
		for (const member of members) {
			if (typeof member !== "object" || member.type !== "object") return null;
			for (const key in member) if (!FOLDABLE_KEYS.has(key)) return null;
			objects.push(member);
		}
		const properties = {};
		const required = new Set();
		for (const object of objects) {
			for (const key in object.properties) {
				if (Object.prototype.hasOwnProperty.call(properties, key)) continue;
				const parts = [];
				for (const other of objects) {
					const part = other.properties?.[key] ?? undeclaredConstraint(other);
					if (part === null || part === void 0) continue;
					if (!parts.some((seen) => JSON.stringify(seen) === JSON.stringify(part))) parts.push(part);
				}
				assignProp(properties, key, parts.length === 1 ? parts[0] : foldObjects(parts) ?? { allOf: parts });
			}
			for (const key of object.required ?? []) required.add(key);
		}
		const folded = {
			type: "object",
			properties
		};
		if (required.size) folded.required = [...required];
		if (objects.every((object) => object.additionalProperties === false)) folded.additionalProperties = false;
		else {
			const constraints = [];
			for (const object of objects) {
				const constraint = undeclaredConstraint(object);
				if (constraint && !constraints.some((seen) => JSON.stringify(seen) === JSON.stringify(constraint))) constraints.push(constraint);
			}
			if (constraints.length === 1) folded.additionalProperties = constraints[0];
			else if (constraints.length > 1) folded.additionalProperties = { allOf: constraints };
		}
		return folded;
	}
	function foldIntersection(json) {
		const allOf = json.allOf;
		if (!Array.isArray(allOf) || allOf.length < 2) return;
		for (const key of FOLDABLE_KEYS) if (key in json) return;
		const unions = allOf.filter((m) => UNION_KEYS.some((k) => Array.isArray(m[k])));
		let folded = null;
		if (!unions.length) folded = foldObjects(allOf);
		else {
			const union = unions[0];
			const keyword = UNION_KEYS.find((k) => Array.isArray(union[k]));
			if (Object.keys(union).length !== 1) return;
			const rest = allOf.filter((m) => m !== union);
			const branches = union[keyword].map((branch) => foldObjects([...rest, branch]));
			if (branches.some((b) => !b)) return;
			folded = { [keyword]: branches };
		}
		if (!folded) return;
		delete json.allOf;
		assignProps(json, folded);
	}
	function finalize(ctx, schema) {
		const root = ctx.seen.get(schema);
		if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
		const flattenRef = (zodSchema) => {
			const seen = ctx.seen.get(zodSchema);
			if (seen.ref === null) return;
			const schema = seen.def ?? seen.schema;
			const _cached = { ...schema };
			const ref = seen.ref;
			seen.ref = null;
			if (ref) {
				flattenRef(ref);
				const refSeen = ctx.seen.get(ref);
				const refSchema = refSeen.schema;
				if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
					schema.allOf = schema.allOf ?? [];
					schema.allOf.push(refSchema);
				} else assignProps(schema, refSchema);
				assignProps(schema, _cached);
				if (zodSchema._zod.parent === ref) for (const key in schema) {
					if (key === "$ref" || key === "allOf") continue;
					if (!(key in _cached)) delete schema[key];
				}
				if (refSchema.$ref && refSeen.def) for (const key in schema) {
					if (key === "$ref" || key === "allOf") continue;
					if (key in refSeen.def && JSON.stringify(schema[key]) === JSON.stringify(refSeen.def[key])) delete schema[key];
				}
			}
			const parent = zodSchema._zod.parent;
			if (parent && parent !== ref) {
				flattenRef(parent);
				const parentSeen = ctx.seen.get(parent);
				if (parentSeen?.schema.$ref) {
					schema.$ref = parentSeen.schema.$ref;
					if (parentSeen.def) for (const key in schema) {
						if (key === "$ref" || key === "allOf") continue;
						if (key in parentSeen.def && JSON.stringify(schema[key]) === JSON.stringify(parentSeen.def[key])) delete schema[key];
					}
				}
			}
			ctx.override({
				zodSchema,
				jsonSchema: schema,
				path: seen.path ?? []
			});
		};
		if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
			for (const entry of [...ctx.seen.entries()].reverse()) flattenRef(entry[0]);
			if (ctx.target !== "openapi-3.0") for (const entry of ctx.seen.entries()) compactTypeUnion(entry[1].def ?? entry[1].schema);
			for (const rewrite of ctx.deferred) rewrite();
			if (ctx.intersections.length) {
				const carriers = new Map();
				for (const seen of ctx.seen.values()) for (const json of [seen.schema, seen.def]) {
					const allOf = json?.allOf;
					if (!Array.isArray(allOf)) continue;
					const existing = carriers.get(allOf);
					if (existing) existing.push(json);
					else carriers.set(allOf, [json]);
				}
				for (const allOf of ctx.intersections) for (const json of carriers.get(allOf) ?? []) foldIntersection(json);
			}
		}
		const result = {};
		if (ctx.target === "draft-2020-12") result.$schema = "https://json-schema.org/draft/2020-12/schema";
		else if (ctx.target === "draft-07") result.$schema = "http://json-schema.org/draft-07/schema#";
		else if (ctx.target === "draft-04") result.$schema = "http://json-schema.org/draft-04/schema#";
		else ctx.target;
		if (ctx.external?.uri) {
			const id = ctx.external.registry.get(schema)?.id;
			if (!id) throw new Error("Schema is missing an `id` property");
			result.$id = ctx.external.uri(id);
		}
		assignProps(result, root.defId ? root.schema : root.def ?? root.schema);
		const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
		if (rootMetaId !== void 0 && result.id === rootMetaId) delete result.id;
		const defs = ctx.external?.defs ?? {};
		if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) for (const entry of ctx.seen.entries()) {
			const seen = entry[1];
			if (seen.def && seen.defId) {
				if (seen.def.id === seen.defId) delete seen.def.id;
				assignProp(defs, seen.defId, seen.def);
			}
		}
		if (ctx.external) ctx.sharedEmitDoneFor = ctx.external;
		if (ctx.external) {} else if (Object.keys(defs).length > 0) {
			if (ctx.target === "draft-2020-12") result.$defs = defs;
			else result.definitions = defs;
		}
		try {
			const finalized = JSON.parse(JSON.stringify(result));
			Object.defineProperty(finalized, "~standard", {
				value: {
					...schema["~standard"],
					jsonSchema: {
						input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
						output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
					}
				},
				enumerable: false,
				writable: false
			});
			return finalized;
		} catch (_err) {
			throw new Error("Error converting schema to JSON.");
		}
	}
	function isTransforming(_schema, _ctx) {
		const ctx = _ctx ?? { seen: new Set() };
		if (ctx.seen.has(_schema)) return false;
		ctx.seen.add(_schema);
		const def = _schema._zod.def;
		if (def.type === "transform") return true;
		if (def.type === "array") return isTransforming(def.element, ctx);
		if (def.type === "set") return isTransforming(def.valueType, ctx);
		if (def.type === "lazy") return isTransforming(def.getter(), ctx);
		if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault" || def.type === "catch") return isTransforming(def.innerType, ctx);
		if (def.type === "intersection") return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
		if (def.type === "record" || def.type === "map") return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
		if (def.type === "pipe") {
			if (_schema._zod.traits.has("$ZodCodec")) return true;
			return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
		}
		if (def.type === "object") {
			for (const key in def.shape) if (isTransforming(def.shape[key], ctx)) return true;
			return false;
		}
		if (def.type === "union") {
			for (const option of def.options) if (isTransforming(option, ctx)) return true;
			return false;
		}
		if (def.type === "tuple") {
			for (const item of def.items) if (isTransforming(item, ctx)) return true;
			if (def.rest && isTransforming(def.rest, ctx)) return true;
			return false;
		}
		return false;
	}
	var FOLDABLE_KEYS, UNION_KEYS, createToJSONSchemaMethod, createStandardJSONSchemaMethod;
	var init_to_json_schema = __esmMin((() => {
		init_registries();
		init_util();
		FOLDABLE_KEYS = new Set([
			"type",
			"properties",
			"required",
			"additionalProperties"
		]);
		UNION_KEYS = ["oneOf", "anyOf"];
		createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
			const ctx = initializeContext({
				...params,
				processors
			});
			processSchema(schema, ctx);
			extractDefs(ctx, schema);
			return finalize(ctx, schema);
		};
		createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
			const { libraryOptions, target } = params ?? {};
			const ctx = initializeContext({
				...libraryOptions ?? {},
				target,
				io,
				processors
			});
			processSchema(schema, ctx);
			extractDefs(ctx, schema);
			return finalize(ctx, schema);
		};
	}));
	function aggregateChecks(schema) {
		const agg = {};
		const def = schema._zod.def;
		const list = schema._zod.traits.has("$ZodCheck") ? [schema, ...def.checks ?? []] : def.checks ?? [];
		for (const ch of list) contributors[ch._zod.def.check]?.(agg, ch._zod.def);
		const bag = schema._zod.bag;
		if (bag.minimum !== void 0) narrowMin(agg, "minimum", bag.minimum);
		if (bag.exclusiveMinimum !== void 0) narrowMin(agg, "exclusiveMinimum", bag.exclusiveMinimum);
		if (bag.maximum !== void 0) narrowMax(agg, "maximum", bag.maximum);
		if (bag.exclusiveMaximum !== void 0) narrowMax(agg, "exclusiveMaximum", bag.exclusiveMaximum);
		if (bag.multipleOf !== void 0) addDivisor(agg, bag.multipleOf);
		if (bag.format !== void 0) {
			agg.format ?? (agg.format = bag.format);
			if (bag.format.includes("int")) agg.isInt = true;
		}
		if (bag.mime) intersectMime(agg, bag.mime);
		for (const pattern of bag.patterns ?? []) addPattern(agg, pattern);
		return agg;
	}
	function inputOptin(schema) {
		const def = schema._zod.def;
		if (def.type === "pipe" && def.in._zod.traits.has("$ZodTransform")) return inputOptin(def.out);
		if (def.type === "catch") return inputOptin(def.innerType);
		return schema._zod.optin;
	}
	function stringifyKeyNames(bySchema, json, visited) {
		if (json.$ref) {
			if (visited.has(json)) return json;
			visited.add(json);
			const def = bySchema.get(json)?.def;
			if (!def) return json;
			const inlined = stringifyKeyNames(bySchema, def, visited);
			return inlined === def ? json : inlined;
		}
		for (const keyword of ["anyOf", "oneOf"]) {
			const branches = json[keyword];
			if (!Array.isArray(branches)) continue;
			const mapped = branches.map((branch) => stringifyKeyNames(bySchema, branch, visited));
			if (mapped.some((branch, i) => branch !== branches[i])) json = {
				...json,
				[keyword]: mapped
			};
		}
		const types = Array.isArray(json.type) ? json.type : [json.type];
		const numericType = !types.includes("string") && types.some((t) => t === "number" || t === "integer");
		const values = json.enum ?? (json.const !== void 0 ? [json.const] : void 0);
		if (!numericType && !values?.some((v) => typeof v === "number")) return json;
		const { minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf, format, id, ...rest } = json;
		if (rest.enum) rest.enum = rest.enum.map((v) => typeof v === "number" ? String(v) : v);
		else if (typeof rest.const === "number") rest.const = String(rest.const);
		if (!numericType) return rest;
		rest.type = "string";
		if (!values) rest.pattern = (types.includes("number") ? number$1 : integer).source;
		return rest;
	}
	function rewriteKeyNames(ctx) {
		const bySchema = new Map();
		for (const entry of ctx.seen.values()) if (entry.def && !bySchema.has(entry.schema)) bySchema.set(entry.schema, entry);
		const rewrites = new Map();
		for (const record of pendingRecords.get(ctx) ?? []) {
			const seen = ctx.seen.get(record);
			const names = (seen?.def ?? seen?.schema)?.propertyNames;
			if (!names || names === true || rewrites.has(names)) continue;
			const rewritten = stringifyKeyNames(bySchema, names, new Set());
			if (rewritten !== names) rewrites.set(names, rewritten);
		}
		if (!rewrites.size) return;
		for (const entry of ctx.seen.values()) for (const carrier of [entry.schema, entry.def]) {
			const rewritten = carrier && rewrites.get(carrier.propertyNames);
			if (rewritten) carrier.propertyNames = rewritten;
		}
	}
	function serializeDefaultValue(value, schema, ctx, json, params) {
		let unrepresentable = false;
		const serialized = JSON.stringify(value, (_, val) => {
			if (typeof val !== "bigint") return val;
			unrepresentable = true;
			return null;
		});
		if (!unrepresentable) return JSON.parse(serialized);
		handleUnrepresentable(schema, ctx, json, params, "BigInt defaults cannot be represented in JSON Schema");
		return UNREPRESENTABLE_DEFAULT;
	}
	var narrowMin, narrowMax, narrowBoth, addDivisor, addPattern, intersectMime, setFormat, minContributor, maxContributor, formatContributor, contributors, formatMap, exactPatterns, exactPattern, stringProcessor, numberProcessor, booleanProcessor, neverProcessor, unknownProcessor, enumProcessor, literalProcessor, customProcessor, transformProcessor, arrayProcessor, objectProcessor, unionProcessor, intersectionProcessor, pendingRecords, recordProcessor, nullableProcessor, nonoptionalProcessor, UNREPRESENTABLE_DEFAULT, defaultProcessor, prefaultProcessor, catchProcessor, pipeProcessor, readonlyProcessor, optionalProcessor;
	var init_json_schema_processors = __esmMin((() => {
		init_regexes();
		init_schemas$1();
		init_to_json_schema();
		init_util();
		narrowMin = (agg, key, value) => {
			if (agg[key] === void 0 || value > agg[key]) agg[key] = value;
		};
		narrowMax = (agg, key, value) => {
			if (agg[key] === void 0 || value < agg[key]) agg[key] = value;
		};
		narrowBoth = (agg, value) => {
			narrowMin(agg, "minimum", value);
			narrowMax(agg, "maximum", value);
		};
		addDivisor = (agg, value) => {
			agg.multipleOf ?? (agg.multipleOf = []);
			if (!agg.multipleOf.includes(value)) agg.multipleOf.push(value);
		};
		addPattern = (agg, pattern) => {
			agg.patterns ?? (agg.patterns = new Set());
			agg.patterns.add(pattern);
		};
		intersectMime = (agg, mime) => {
			agg.mime = agg.mime ? agg.mime.filter((m) => mime.includes(m)) : [...mime];
		};
		setFormat = (agg, format) => {
			agg.format = format;
			if (format.includes("int")) agg.isInt = true;
		};
		minContributor = (agg, def) => narrowMin(agg, "minimum", def.minimum);
		maxContributor = (agg, def) => narrowMax(agg, "maximum", def.maximum);
		formatContributor = (ranges) => (agg, def) => {
			setFormat(agg, def.format);
			const [minimum, maximum] = ranges[def.format];
			narrowMin(agg, "minimum", minimum);
			narrowMax(agg, "maximum", maximum);
		};
		contributors = {
			greater_than: (agg, def) => narrowMin(agg, def.inclusive ? "minimum" : "exclusiveMinimum", def.value),
			less_than: (agg, def) => narrowMax(agg, def.inclusive ? "maximum" : "exclusiveMaximum", def.value),
			multiple_of: (agg, def) => addDivisor(agg, def.value),
			number_format: formatContributor(NUMBER_FORMAT_RANGES),
			bigint_format: formatContributor(BIGINT_FORMAT_RANGES),
			min_length: minContributor,
			max_length: maxContributor,
			length_equals: (agg, def) => narrowBoth(agg, def.length),
			min_size: minContributor,
			max_size: maxContributor,
			size_equals: (agg, def) => narrowBoth(agg, def.size),
			string_format: (agg, def) => {
				setFormat(agg, def.format);
				if (def.pattern) addPattern(agg, def.pattern);
				if (def.format === "base64" || def.format === "base64url") agg.contentEncoding = def.format;
				if (def.local || def.precision === -1) agg.laxFormat = true;
			},
			mime_type: (agg, def) => intersectMime(agg, def.mime)
		};
		formatMap = {
			guid: "uuid",
			url: "uri",
			datetime: "date-time",
			json_string: "json-string",
			regex: ""
		};
		exactPatterns = new Map([[base64Charset, base64], [base64urlCharset, base64url]]);
		exactPattern = (p) => exactPatterns.get(p) ?? p;
		stringProcessor = (schema, ctx, _json, _params) => {
			const json = _json;
			json.type = "string";
			const { minimum, maximum, format, patterns, contentEncoding, laxFormat } = aggregateChecks(schema);
			if (typeof minimum === "number") json.minLength = minimum;
			if (typeof maximum === "number") json.maxLength = maximum;
			if (format) {
				json.format = formatMap[format] ?? format;
				if (json.format === "") delete json.format;
				if (format === "time" || laxFormat) delete json.format;
			}
			if (contentEncoding) json.contentEncoding = contentEncoding;
			if (patterns && patterns.size > 0) {
				const patternList = [...patterns].map(exactPattern);
				if (patternList.length === 1) json.pattern = patternList[0].source;
				else if (patternList.length > 1) json.allOf = [...patternList.map((regex) => ({
					...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
					pattern: regex.source
				}))];
			}
		};
		numberProcessor = (schema, ctx, _json, params) => {
			const json = _json;
			const { minimum, maximum, multipleOf, exclusiveMaximum, exclusiveMinimum, isInt } = aggregateChecks(schema);
			json.type = isInt ? "integer" : "number";
			const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
			const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
			const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
			if (exMin) {
				if (legacy) {
					json.minimum = exclusiveMinimum;
					json.exclusiveMinimum = true;
				} else json.exclusiveMinimum = exclusiveMinimum;
			} else if (typeof minimum === "number") json.minimum = minimum;
			if (exMax) {
				if (legacy) {
					json.maximum = exclusiveMaximum;
					json.exclusiveMaximum = true;
				} else json.exclusiveMaximum = exclusiveMaximum;
			} else if (typeof maximum === "number") json.maximum = maximum;
			if (multipleOf) {
				const divisors = new Set();
				for (const divisor of multipleOf) if (Number.isFinite(divisor) && divisor !== 0) divisors.add(Math.abs(divisor));
				else handleUnrepresentable(schema, ctx, json, params, `A multipleOf divisor of ${divisor} cannot be represented in JSON Schema`);
				const [first, ...rest] = divisors;
				if (first !== void 0) json.multipleOf = first;
				if (rest.length) json.allOf = [...json.allOf ?? [], ...rest.map((m) => ({ multipleOf: m }))];
			}
		};
		booleanProcessor = (_schema, _ctx, json, _params) => {
			json.type = "boolean";
		};
		neverProcessor = (_schema, _ctx, json, _params) => {
			json.not = {};
		};
		unknownProcessor = (_schema, _ctx, _json, _params) => {};
		enumProcessor = (schema, _ctx, json, _params) => {
			const values = getEnumValues(schema._zod.def.entries);
			if (values.length === 0) {
				json.not = {};
				return;
			}
			if (values.every((v) => typeof v === "number")) json.type = "number";
			if (values.every((v) => typeof v === "string")) json.type = "string";
			json.enum = values;
		};
		literalProcessor = (schema, ctx, json, params) => {
			const def = schema._zod.def;
			if (def.values.length === 0) {
				json.not = {};
				return;
			}
			const vals = [];
			for (const val of def.values) if (val === void 0) {
				if (handleUnrepresentable(schema, ctx, json, params, "Literal `undefined` cannot be represented in JSON Schema")) return;
			} else if (typeof val === "bigint") {
				if (handleUnrepresentable(schema, ctx, json, params, "BigInt literals cannot be represented in JSON Schema")) return;
				vals.push(Number(val));
			} else vals.push(val);
			if (vals.length === 0) {} else if (vals.length === 1) {
				const val = vals[0];
				json.type = val === null ? "null" : typeof val;
				if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") json.enum = [val];
				else json.const = val;
			} else {
				if (vals.every((v) => typeof v === "number")) json.type = "number";
				if (vals.every((v) => typeof v === "string")) json.type = "string";
				if (vals.every((v) => typeof v === "boolean")) json.type = "boolean";
				if (vals.every((v) => v === null)) json.type = "null";
				json.enum = vals;
			}
		};
		customProcessor = (schema, ctx, json, params) => {
			handleUnrepresentable(schema, ctx, json, params, "Custom types cannot be represented in JSON Schema");
		};
		transformProcessor = (schema, ctx, json, params) => {
			handleUnrepresentable(schema, ctx, json, params, "Transforms cannot be represented in JSON Schema");
		};
		arrayProcessor = (schema, ctx, _json, params) => {
			const json = _json;
			const def = schema._zod.def;
			const { minimum, maximum } = aggregateChecks(schema);
			if (typeof minimum === "number") json.minItems = minimum;
			if (typeof maximum === "number") json.maxItems = maximum;
			json.type = "array";
			json.items = processSchema(def.element, ctx, {
				...params,
				path: [...params.path, "items"]
			});
		};
		objectProcessor = (schema, ctx, _json, params) => {
			const json = _json;
			const def = schema._zod.def;
			const shape = def.shape;
			if (Object.getOwnPropertySymbols(shape).length && handleUnrepresentable(schema, ctx, json, params, "Symbol keys cannot be represented in JSON Schema")) return;
			json.type = "object";
			json.properties = {};
			for (const key in shape) assignProp(json.properties, key, processSchema(shape[key], ctx, {
				...params,
				path: [
					...params.path,
					"properties",
					key
				]
			}));
			const requiredKeys = [];
			for (const key of Object.keys(shape)) {
				const field = def.shape[key];
				if (ctx.io === "input" ? inputOptin(field) === void 0 : field._zod.optout === void 0) requiredKeys.push(key);
			}
			if (requiredKeys.length > 0) json.required = requiredKeys;
			if (def.catchall?._zod.def.type === "never") json.additionalProperties = false;
			else if (!def.catchall) {
				if (ctx.io === "output") json.additionalProperties = false;
			} else if (def.catchall) json.additionalProperties = processSchema(def.catchall, ctx, {
				...params,
				path: [...params.path, "additionalProperties"]
			});
		};
		unionProcessor = (schema, ctx, json, params) => {
			const def = schema._zod.def;
			const isExclusive = def.inclusive === false;
			const options = def.options.map((x, i) => processSchema(x, ctx, {
				...params,
				path: [
					...params.path,
					isExclusive ? "oneOf" : "anyOf",
					i
				]
			}));
			if (isExclusive) json.oneOf = options;
			else json.anyOf = options;
		};
		intersectionProcessor = (schema, ctx, json, params) => {
			const def = schema._zod.def;
			const a = processSchema(def.left, ctx, {
				...params,
				path: [
					...params.path,
					"allOf",
					0
				]
			});
			const b = processSchema(def.right, ctx, {
				...params,
				path: [
					...params.path,
					"allOf",
					1
				]
			});
			const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
			const allOf = [...isSimpleIntersection(a) ? a.allOf : [a], ...isSimpleIntersection(b) ? b.allOf : [b]];
			json.allOf = allOf;
			ctx.intersections.push(allOf);
		};
		pendingRecords = new WeakMap();
		recordProcessor = (schema, ctx, _json, params) => {
			const json = _json;
			const def = schema._zod.def;
			json.type = "object";
			const keyType = def.keyType;
			const patterns = aggregateChecks(keyType).patterns;
			if (def.mode === "loose" && patterns && patterns.size > 0) {
				const valueSchema = processSchema(def.valueType, ctx, {
					...params,
					path: [
						...params.path,
						"patternProperties",
						"*"
					]
				});
				json.patternProperties = {};
				for (const pattern of patterns) assignProp(json.patternProperties, exactPattern(pattern).source, valueSchema);
			} else {
				if (ctx.target === "draft-07" || ctx.target === "draft-2020-12") {
					json.propertyNames = processSchema(def.keyType, ctx, {
						...params,
						path: [...params.path, "propertyNames"]
					});
					let pending = pendingRecords.get(ctx);
					if (!pending) {
						pending = [];
						pendingRecords.set(ctx, pending);
						ctx.deferred.push(() => rewriteKeyNames(ctx));
					}
					pending.push(schema);
				}
				json.additionalProperties = processSchema(def.valueType, ctx, {
					...params,
					path: [...params.path, "additionalProperties"]
				});
			}
			const keyValues = keyType._zod.values;
			const omittableOnInput = ctx.io === "input" && inputOptin(def.valueType) !== void 0;
			if (keyValues && !def.partial && !omittableOnInput) {
				const validKeyValues = [...keyValues].filter((v) => typeof v === "string" || typeof v === "number");
				if (validKeyValues.length > 0) json.required = validKeyValues.map(String);
			}
		};
		nullableProcessor = (schema, ctx, json, params) => {
			const def = schema._zod.def;
			const inner = processSchema(def.innerType, ctx, params);
			const seen = ctx.seen.get(schema);
			if (ctx.target === "openapi-3.0") {
				seen.ref = def.innerType;
				json.nullable = true;
			} else json.anyOf = [inner, { type: "null" }];
		};
		nonoptionalProcessor = (schema, ctx, _json, params) => {
			const def = schema._zod.def;
			processSchema(def.innerType, ctx, params);
			const seen = ctx.seen.get(schema);
			seen.ref = def.innerType;
		};
		UNREPRESENTABLE_DEFAULT = Symbol();
		defaultProcessor = (schema, ctx, json, params) => {
			const def = schema._zod.def;
			processSchema(def.innerType, ctx, params);
			const seen = ctx.seen.get(schema);
			seen.ref = def.innerType;
			const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
			if (value !== UNREPRESENTABLE_DEFAULT) json.default = value;
		};
		prefaultProcessor = (schema, ctx, json, params) => {
			const def = schema._zod.def;
			processSchema(def.innerType, ctx, params);
			const seen = ctx.seen.get(schema);
			seen.ref = def.innerType;
			if (ctx.io !== "input") return;
			const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
			if (value !== UNREPRESENTABLE_DEFAULT) json._prefault = value;
		};
		catchProcessor = (schema, ctx, json, params) => {
			const def = schema._zod.def;
			processSchema(def.innerType, ctx, params);
			const seen = ctx.seen.get(schema);
			seen.ref = def.innerType;
			let catchValue;
			try {
				catchValue = def.catchValue(void 0);
			} catch {
				handleUnrepresentable(schema, ctx, json, params, "Dynamic catch values are not supported in JSON Schema");
				return;
			}
			json.default = catchValue;
		};
		pipeProcessor = (schema, ctx, _json, params) => {
			const def = schema._zod.def;
			const inIsTransform = def.in._zod.traits.has("$ZodTransform");
			const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
			processSchema(innerType, ctx, params);
			const seen = ctx.seen.get(schema);
			seen.ref = innerType;
		};
		readonlyProcessor = (schema, ctx, json, params) => {
			const def = schema._zod.def;
			processSchema(def.innerType, ctx, params);
			const seen = ctx.seen.get(schema);
			seen.ref = def.innerType;
			json.readOnly = true;
		};
		optionalProcessor = (schema, ctx, _json, params) => {
			const def = schema._zod.def;
			processSchema(def.innerType, ctx, params);
			const seen = ctx.seen.get(schema);
			seen.ref = def.innerType;
		};
	}));
	var init_core = __esmMin((() => {
		init_core$1();
		init_parse$1();
		init_errors$1();
		init_schemas$1();
		init_memoizer();
		init_checks$1();
		init_versions();
		init_util();
		init_regexes();
		init_en();
		init_registries();
		init_doc();
		init_compile();
		init_api();
		init_to_json_schema();
		init_json_schema_processors();
	}));
	var init_checks = __esmMin((() => {
		init_core();
	}));
	function _lazyMethod(proto, key, make) {
		Object.defineProperty(proto, key, {
			configurable: true,
			enumerable: false,
			get() {
				const value = make(this);
				Object.defineProperty(this, key, {
					value,
					configurable: true,
					writable: true
				});
				return value;
			},
			set(value) {
				Object.defineProperty(this, key, {
					value,
					configurable: true,
					writable: true
				});
			}
		});
	}
	var _installedErrorProtos, initializer, ZodRealError;
	var init_errors = __esmMin((() => {
		init_core();
		init_util();
		_installedErrorProtos = new WeakSet([Object.prototype, Error.prototype]);
		initializer = (inst, issues) => {
			$ZodError.init(inst, issues);
			inst.name = "ZodError";
			const proto = Object.getPrototypeOf(inst);
			if (_installedErrorProtos.has(proto)) return;
			_installedErrorProtos.add(proto);
			_lazyMethod(proto, "format", (self) => (mapper) => formatError(self, mapper));
			_lazyMethod(proto, "flatten", (self) => (mapper) => flattenError(self, mapper));
			_lazyMethod(proto, "addIssue", (self) => (issue) => {
				self.issues.push(issue);
				self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
			});
			_lazyMethod(proto, "addIssues", (self) => (issues) => {
				self.issues.push(...issues);
				self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
			});
			Object.defineProperty(proto, "isEmpty", {
				configurable: true,
				enumerable: false,
				get() {
					return this.issues.length === 0;
				}
			});
		};
		ZodRealError = $constructor("ZodError", initializer, void 0, { Parent: Error });
	}));
	var parse$1, parseAsync, safeParse, safeParseAsync, encode, decode$1, encodeAsync, decodeAsync, safeEncode, safeDecode, safeEncodeAsync, safeDecodeAsync;
	var init_parse = __esmMin((() => {
		init_core();
		init_errors();
		parse$1 = _parse(ZodRealError);
		parseAsync = _parseAsync(ZodRealError);
		safeParse = _safeParse(ZodRealError);
		safeParseAsync = _safeParseAsync(ZodRealError);
		encode = _encode(ZodRealError);
		decode$1 = _decode(ZodRealError);
		encodeAsync = _encodeAsync(ZodRealError);
		decodeAsync = _decodeAsync(ZodRealError);
		safeEncode = _safeEncode(ZodRealError);
		safeDecode = _safeDecode(ZodRealError);
		safeEncodeAsync = _safeEncodeAsync(ZodRealError);
		safeDecodeAsync = _safeDecodeAsync(ZodRealError);
	}));
	function _ensureDefaultLocale() {
		if (!globalConfig.localeError) config(en_default());
	}
	function _ensureDefaultMemoizer() {
		if (!globalConfig.memoizer) config({ memoizer: memoizer() });
	}
	function string(params) {
		return _string(ZodString, params);
	}
	function url(params) {
		return _url(ZodURL, params);
	}
	function number(params) {
		return _number(ZodNumber, params);
	}
	function int(params) {
		return _int(ZodNumberFormat, params);
	}
	function boolean(params) {
		return _boolean(ZodBoolean, params);
	}
	function unknown() {
		return _unknown(ZodUnknown);
	}
	function never(params) {
		return _never(ZodNever, params);
	}
	function array(element, params) {
		return _array(ZodArray, element, params);
	}
	function strictObject(shape, params) {
		return new ZodObject({
			type: "object",
			shape,
			catchall: never(),
			...normalizeParams(params)
		});
	}
	function union(options, params) {
		return new ZodUnion({
			type: "union",
			options,
			...normalizeParams(params)
		});
	}
	function intersection(left, right) {
		return new ZodIntersection({
			type: "intersection",
			left,
			right
		});
	}
	function record$1(keyType, valueType, params) {
		if (!valueType || !valueType._zod) return new ZodRecord({
			type: "record",
			keyType: string(),
			valueType: keyType,
			...normalizeParams(valueType)
		});
		return new ZodRecord({
			type: "record",
			keyType,
			valueType,
			...normalizeParams(params)
		});
	}
	function partialRecord(keyType, valueType, params) {
		return new ZodRecord({
			type: "record",
			keyType,
			valueType,
			...normalizeParams(params),
			partial: true
		});
	}
	function _enum(values, params) {
		const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
		return new ZodEnum({
			type: "enum",
			entries,
			...normalizeParams(params)
		});
	}
	function literal$2(value, params) {
		return new ZodLiteral({
			type: "literal",
			values: Array.isArray(value) ? value : [value],
			...normalizeParams(params)
		});
	}
	function transform(fn) {
		return new ZodTransform({
			type: "transform",
			transform: fn
		});
	}
	function optional(innerType) {
		return new ZodOptional({
			type: "optional",
			innerType
		});
	}
	function exactOptional(innerType) {
		return new ZodExactOptional({
			type: "optional",
			innerType
		});
	}
	function nullable(innerType) {
		return new ZodNullable({
			type: "nullable",
			innerType
		});
	}
	function _default(innerType, defaultValue) {
		return new ZodDefault({
			type: "default",
			innerType,
			get defaultValue() {
				return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
			}
		});
	}
	function prefault(innerType, defaultValue) {
		return new ZodPrefault({
			type: "prefault",
			innerType,
			get defaultValue() {
				return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
			}
		});
	}
	function nonoptional(innerType, params) {
		return new ZodNonOptional({
			type: "nonoptional",
			innerType,
			...normalizeParams(params)
		});
	}
	function _catch(innerType, catchValue) {
		return new ZodCatch({
			type: "catch",
			innerType,
			catchValue: typeof catchValue === "function" ? catchValue : constantCatch(catchValue)
		});
	}
	function pipe(in_, out) {
		return new ZodPipe({
			type: "pipe",
			in: in_,
			out
		});
	}
	function readonly(innerType) {
		return new ZodReadonly({
			type: "readonly",
			innerType
		});
	}
	function refine(fn, _params = {}) {
		return _refine(ZodCustom, fn, _params);
	}
	function superRefine(fn, params) {
		return _superRefine(fn, params);
	}
	function preprocess(fn, schema) {
		return new ZodPreprocess({
			type: "pipe",
			in: transform(fn),
			out: schema
		});
	}
	var ZodType, _ZodString, ZodString, ZodStringFormat, ZodISODateTime, ZodISODate, ZodISOTime, ZodISODuration, ZodEmail, ZodGUID, ZodUUID, ZodURL, ZodEmoji, ZodNanoID, ZodCUID, ZodCUID2, ZodULID, ZodXID, ZodKSUID, ZodIPv4, ZodIPv6, ZodCIDRv4, ZodCIDRv6, ZodBase64, ZodBase64URL, ZodE164, ZodJWT, ZodNumber, ZodNumberFormat, ZodBoolean, ZodUnknown, ZodNever, ZodArray, ZodObject, ZodUnion, ZodIntersection, ZodRecord, ZodEnum, ZodLiteral, ZodTransform, ZodOptional, ZodExactOptional, ZodNullable, ZodDefault, ZodPrefault, ZodNonOptional, ZodCatch, ZodPipe, ZodPreprocess, ZodReadonly, ZodCustom;
	var init_schemas = __esmMin((() => {
		init_core();
		init_json_schema_processors();
		init_to_json_schema();
		init_en();
		init_checks();
		init_parse();
		ZodType = $constructor("ZodType", (inst, def) => {
			_ensureDefaultLocale();
			$ZodType.init(inst, def);
			inst.def = def;
			inst.type = def.type;
			return inst;
		}, {
			check(...chks) {
				const def = this.def;
				return this.clone(mergeDefs(def, { checks: [...def.checks ?? [], ...chks.map((ch) => typeof ch === "function" ? { _zod: {
					check: ch,
					def: { check: "custom" },
					onattach: []
				} } : ch)] }), { parent: true });
			},
			with(...chks) {
				return this.check(...chks);
			},
			clone(def, params) {
				return clone$1(this, def, params);
			},
			brand() {
				return this;
			},
			register(reg, meta) {
				reg.add(this, meta);
				return this;
			},
			refine(check, params) {
				return this.check(refine(check, params));
			},
			superRefine(refinement, params) {
				return this.check(superRefine(refinement, params));
			},
			overwrite(fn) {
				return this.check(_overwrite(fn));
			},
			optional() {
				return optional(this);
			},
			exactOptional() {
				return exactOptional(this);
			},
			nullable() {
				return nullable(this);
			},
			nullish() {
				return optional(nullable(this));
			},
			nonoptional(params) {
				return nonoptional(this, params);
			},
			array() {
				return array(this);
			},
			or(arg) {
				return union([this, arg]);
			},
			and(arg) {
				return intersection(this, arg);
			},
			transform(tx) {
				return pipe(this, transform(tx));
			},
			default(d) {
				return _default(this, d);
			},
			prefault(d) {
				return prefault(this, d);
			},
			catch(params) {
				return _catch(this, params);
			},
			pipe(target) {
				return pipe(this, target);
			},
			readonly() {
				return readonly(this);
			},
			describe(description) {
				const cl = this.clone();
				globalRegistry.add(cl, { description });
				return cl;
			},
			meta(...args) {
				if (args.length === 0) return globalRegistry.get(this);
				const cl = this.clone();
				globalRegistry.add(cl, args[0]);
				return cl;
			},
			isOptional() {
				return this.safeParse(void 0).success;
			},
			isNullable() {
				return this.safeParse(null).success;
			},
			apply(fn, ...args) {
				return args.length === 0 ? fn(this) : fn(this, ...args);
			},
			get "~standard"() {
				return hide(this, "~standard", {
					...standardProps(this),
					jsonSchema: {
						input: createStandardJSONSchemaMethod(this, "input"),
						output: createStandardJSONSchemaMethod(this, "output")
					}
				});
			},
			set "~standard"(value) {
				own$1(this, "~standard", value);
			},
			parse: function _parse(data, params) {
				return parse$1(this, data, params, { callee: _parse });
			},
			parseAsync: async function _parseAsync(data, params) {
				return await parseAsync(this, data, params, { callee: _parseAsync });
			},
			safeParse(data, params) {
				return safeParse(this, data, params);
			},
			async safeParseAsync(data, params) {
				return safeParseAsync(this, data, params);
			},
			get spa() {
				return this?.safeParseAsync;
			},
			set spa(value) {
				own$1(this, "spa", value);
			},
			validate(data, params) {
				return validate(this, data, params);
			},
			validateAsync(data, params) {
				return validateAsync$1(this, data, params);
			},
			encode: function _encode(data, params) {
				return encode(this, data, params, { callee: _encode });
			},
			decode: function _decode(data, params) {
				return decode$1(this, data, params, { callee: _decode });
			},
			encodeAsync: async function _encodeAsync(data, params) {
				return await encodeAsync(this, data, params, { callee: _encodeAsync });
			},
			decodeAsync: async function _decodeAsync(data, params) {
				return await decodeAsync(this, data, params, { callee: _decodeAsync });
			},
			safeEncode(data, params) {
				return safeEncode(this, data, params);
			},
			safeDecode(data, params) {
				return safeDecode(this, data, params);
			},
			async safeEncodeAsync(data, params) {
				return safeEncodeAsync(this, data, params);
			},
			async safeDecodeAsync(data, params) {
				return safeDecodeAsync(this, data, params);
			},
			toJSONSchema(params) {
				return createToJSONSchemaMethod(this, {})(params);
			},
			get description() {
				return globalRegistry.get(this)?.description;
			},
			get _def() {
				return this._zod.def;
			}
		});
		_ZodString = $constructor("_ZodString", (inst, def) => {
			$ZodString.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
		}, derived({
			format: (inst) => aggregateChecks(inst).format ?? null,
			minLength: (inst) => aggregateChecks(inst).minimum ?? null,
			maxLength: (inst) => aggregateChecks(inst).maximum ?? null
		}, {
			regex(...args) {
				return this.check(_regex(...args));
			},
			includes(...args) {
				return this.check(_includes(...args));
			},
			startsWith(...args) {
				return this.check(_startsWith(...args));
			},
			endsWith(...args) {
				return this.check(_endsWith(...args));
			},
			min(...args) {
				return this.check(_minLength(...args));
			},
			max(...args) {
				return this.check(_maxLength(...args));
			},
			length(...args) {
				return this.check(_length(...args));
			},
			nonempty(...args) {
				return this.check(_minLength(1, ...args));
			},
			lowercase(params) {
				return this.check(_lowercase(params));
			},
			uppercase(params) {
				return this.check(_uppercase(params));
			},
			trim() {
				return this.check(_trim());
			},
			normalize(...args) {
				return this.check(_normalize(...args));
			},
			toLowerCase() {
				return this.check(_toLowerCase());
			},
			toUpperCase() {
				return this.check(_toUpperCase());
			},
			slugify() {
				return this.check(_slugify());
			}
		}));
		ZodString = $constructor("ZodString", (inst, def) => {
			$ZodString.init(inst, def);
			_ZodString.init(inst, def);
		}, {
			email(params) {
				return this.check(_email(ZodEmail, params));
			},
			url(params) {
				return this.check(_url(ZodURL, params));
			},
			jwt(params) {
				return this.check(_jwt(ZodJWT, params));
			},
			emoji(params) {
				return this.check(_emoji(ZodEmoji, params));
			},
			guid(params) {
				return this.check(_guid(ZodGUID, params));
			},
			uuid(params) {
				return this.check(_uuid(ZodUUID, params));
			},
			uuidv4(params) {
				return this.check(_uuidv4(ZodUUID, params));
			},
			uuidv6(params) {
				return this.check(_uuidv6(ZodUUID, params));
			},
			uuidv7(params) {
				return this.check(_uuidv7(ZodUUID, params));
			},
			nanoid(params) {
				return this.check(_nanoid(ZodNanoID, params));
			},
			cuid(params) {
				return this.check(_cuid(ZodCUID, params));
			},
			cuid2(params) {
				return this.check(_cuid2(ZodCUID2, params));
			},
			ulid(params) {
				return this.check(_ulid(ZodULID, params));
			},
			base64(params) {
				return this.check(_base64(ZodBase64, params));
			},
			base64url(params) {
				return this.check(_base64url(ZodBase64URL, params));
			},
			xid(params) {
				return this.check(_xid(ZodXID, params));
			},
			ksuid(params) {
				return this.check(_ksuid(ZodKSUID, params));
			},
			ipv4(params) {
				return this.check(_ipv4(ZodIPv4, params));
			},
			ipv6(params) {
				return this.check(_ipv6(ZodIPv6, params));
			},
			cidrv4(params) {
				return this.check(_cidrv4(ZodCIDRv4, params));
			},
			cidrv6(params) {
				return this.check(_cidrv6(ZodCIDRv6, params));
			},
			e164(params) {
				return this.check(_e164(ZodE164, params));
			},
			datetime(params) {
				return this.check(_isoDateTime(ZodISODateTime, params));
			},
			date(params) {
				return this.check(_isoDate(ZodISODate, params));
			},
			time(params) {
				return this.check(_isoTime(ZodISOTime, params));
			},
			duration(params) {
				return this.check(_isoDuration(ZodISODuration, params));
			}
		});
		ZodStringFormat = $constructor("ZodStringFormat", (inst, def) => {
			$ZodStringFormat.init(inst, def);
			_ZodString.init(inst, def);
		});
		ZodISODateTime = $constructor("ZodISODateTime", (inst, def) => {
			$ZodISODateTime.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodISODate = $constructor("ZodISODate", (inst, def) => {
			$ZodISODate.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodISOTime = $constructor("ZodISOTime", (inst, def) => {
			$ZodISOTime.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodISODuration = $constructor("ZodISODuration", (inst, def) => {
			$ZodISODuration.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodEmail = $constructor("ZodEmail", (inst, def) => {
			$ZodEmail.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodGUID = $constructor("ZodGUID", (inst, def) => {
			$ZodGUID.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodUUID = $constructor("ZodUUID", (inst, def) => {
			$ZodUUID.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodURL = $constructor("ZodURL", (inst, def) => {
			$ZodURL.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodEmoji = $constructor("ZodEmoji", (inst, def) => {
			$ZodEmoji.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodNanoID = $constructor("ZodNanoID", (inst, def) => {
			$ZodNanoID.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodCUID = $constructor("ZodCUID", (inst, def) => {
			$ZodCUID.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodCUID2 = $constructor("ZodCUID2", (inst, def) => {
			$ZodCUID2.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodULID = $constructor("ZodULID", (inst, def) => {
			$ZodULID.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodXID = $constructor("ZodXID", (inst, def) => {
			$ZodXID.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodKSUID = $constructor("ZodKSUID", (inst, def) => {
			$ZodKSUID.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodIPv4 = $constructor("ZodIPv4", (inst, def) => {
			$ZodIPv4.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodIPv6 = $constructor("ZodIPv6", (inst, def) => {
			$ZodIPv6.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodCIDRv4 = $constructor("ZodCIDRv4", (inst, def) => {
			$ZodCIDRv4.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodCIDRv6 = $constructor("ZodCIDRv6", (inst, def) => {
			$ZodCIDRv6.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodBase64 = $constructor("ZodBase64", (inst, def) => {
			$ZodBase64.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodBase64URL = $constructor("ZodBase64URL", (inst, def) => {
			$ZodBase64URL.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodE164 = $constructor("ZodE164", (inst, def) => {
			$ZodE164.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodJWT = $constructor("ZodJWT", (inst, def) => {
			$ZodJWT.init(inst, def);
			ZodStringFormat.init(inst, def);
		});
		ZodNumber = $constructor("ZodNumber", (inst, def) => {
			$ZodNumber.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
			inst.isFinite = true;
		}, derived({
			minValue: (inst) => {
				const { minimum, exclusiveMinimum } = aggregateChecks(inst);
				return Math.max(minimum ?? Number.NEGATIVE_INFINITY, exclusiveMinimum ?? Number.NEGATIVE_INFINITY);
			},
			maxValue: (inst) => {
				const { maximum, exclusiveMaximum } = aggregateChecks(inst);
				return Math.min(maximum ?? Number.POSITIVE_INFINITY, exclusiveMaximum ?? Number.POSITIVE_INFINITY);
			},
			isInt: (inst) => {
				const { isInt, multipleOf } = aggregateChecks(inst);
				return !!isInt || !!multipleOf?.some(Number.isSafeInteger);
			},
			format: (inst) => aggregateChecks(inst).format ?? null
		}, {
			gt(value, params) {
				return this.check(_gt(value, params));
			},
			gte(value, params) {
				return this.check(_gte(value, params));
			},
			min(value, params) {
				return this.check(_gte(value, params));
			},
			lt(value, params) {
				return this.check(_lt(value, params));
			},
			lte(value, params) {
				return this.check(_lte(value, params));
			},
			max(value, params) {
				return this.check(_lte(value, params));
			},
			int(params) {
				return this.check(int(params));
			},
			safe(params) {
				return this.check(int(params));
			},
			positive(params) {
				return this.check(_gt(0, params));
			},
			nonnegative(params) {
				return this.check(_gte(0, params));
			},
			negative(params) {
				return this.check(_lt(0, params));
			},
			nonpositive(params) {
				return this.check(_lte(0, params));
			},
			multipleOf(value, params) {
				return this.check(_multipleOf(value, params));
			},
			step(value, params) {
				return this.check(_multipleOf(value, params));
			},
			finite() {
				return this;
			}
		}));
		ZodNumberFormat = $constructor("ZodNumberFormat", (inst, def) => {
			$ZodNumberFormat.init(inst, def);
			ZodNumber.init(inst, def);
		});
		ZodBoolean = $constructor("ZodBoolean", (inst, def) => {
			$ZodBoolean.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
		});
		ZodUnknown = $constructor("ZodUnknown", (inst, def) => {
			$ZodUnknown.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => unknownProcessor(inst, ctx, json, params);
		});
		ZodNever = $constructor("ZodNever", (inst, def) => {
			$ZodNever.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
		});
		ZodArray = $constructor("ZodArray", (inst, def) => {
			_ensureDefaultMemoizer();
			$ZodArray.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
			inst.element = def.element;
		}, {
			min(n, params) {
				return this.check(_minLength(n, params));
			},
			nonempty(params) {
				return this.check(_minLength(1, params));
			},
			max(n, params) {
				return this.check(_maxLength(n, params));
			},
			length(n, params) {
				return this.check(_length(n, params));
			},
			unwrap() {
				return this.element;
			}
		});
		ZodObject = $constructor("ZodObject", (inst, def) => {
			_ensureDefaultMemoizer();
			$ZodObjectJIT.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
			installLazyProp(inst, "shape", (self) => self._zod.def.shape, false);
		}, {
			keyof() {
				return _enum(Object.keys(this._zod.def.shape));
			},
			catchall(catchall) {
				return this.clone(mergeDefs(this._zod.def, { catchall }));
			},
			passthrough() {
				return this.clone(mergeDefs(this._zod.def, { catchall: unknown() }));
			},
			loose() {
				return this.clone(mergeDefs(this._zod.def, { catchall: unknown() }));
			},
			strict() {
				return this.clone(mergeDefs(this._zod.def, { catchall: never() }));
			},
			strip() {
				return this.clone(mergeDefs(this._zod.def, { catchall: void 0 }));
			},
			extend(incoming) {
				return extend(this, incoming);
			},
			safeExtend(incoming) {
				return safeExtend(this, incoming);
			},
			merge(other) {
				return merge(this, other);
			},
			pick(mask) {
				return pick(this, mask);
			},
			omit(mask) {
				return omit(this, mask);
			},
			partial(...args) {
				return partial(ZodOptional, this, args[0]);
			},
			exactPartial(...args) {
				return partial(ZodExactOptional, this, args[0], "exactPartial");
			},
			required(...args) {
				return required(ZodNonOptional, this, args[0]);
			}
		});
		ZodUnion = $constructor("ZodUnion", (inst, def) => {
			$ZodUnion.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
			inst.options = def.options;
		});
		ZodIntersection = $constructor("ZodIntersection", (inst, def) => {
			$ZodIntersection.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
		});
		ZodRecord = $constructor("ZodRecord", (inst, def) => {
			_ensureDefaultMemoizer();
			$ZodRecord.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => recordProcessor(inst, ctx, json, params);
			inst.keyType = def.keyType;
			inst.valueType = def.valueType;
		});
		ZodEnum = $constructor("ZodEnum", (inst, def) => {
			$ZodEnum.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
			inst.enum = def.entries;
			inst.options = [...inst._zod.values];
			const keys = new Set(Object.keys(def.entries));
			inst.extract = (values, params) => {
				const newEntries = {};
				for (const value of values) if (keys.has(value)) newEntries[value] = def.entries[value];
				else throw new Error(`Key ${value} not found in enum`);
				return new ZodEnum({
					...def,
					checks: [],
					...normalizeParams(params),
					entries: newEntries
				});
			};
			inst.exclude = (values, params) => {
				const newEntries = { ...def.entries };
				for (const value of values) if (keys.has(value)) delete newEntries[value];
				else throw new Error(`Key ${value} not found in enum`);
				return new ZodEnum({
					...def,
					checks: [],
					...normalizeParams(params),
					entries: newEntries
				});
			};
		});
		ZodLiteral = $constructor("ZodLiteral", (inst, def) => {
			$ZodLiteral.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => literalProcessor(inst, ctx, json, params);
			inst.values = new Set(def.values);
			Object.defineProperty(inst, "value", { get() {
				if (def.values.length > 1) throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
				return def.values[0];
			} });
		});
		ZodTransform = $constructor("ZodTransform", (inst, def) => {
			_ensureDefaultMemoizer();
			$ZodTransform.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
			inst._zod.parse = (payload, _ctx) => {
				if (_ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
				payload.addIssue = (issue$1) => {
					if (typeof issue$1 === "string") payload.issues.push(issue(issue$1, payload.value, def));
					else {
						const _issue = issue$1;
						if (_issue.fatal) _issue.continue = false;
						_issue.code ?? (_issue.code = "custom");
						if (!("input" in _issue)) _issue.input = payload.value;
						_issue.inst ?? (_issue.inst = inst);
						payload.issues.push(issue(_issue));
					}
				};
				const output = def.transform(payload.value, payload);
				if (output instanceof Promise) return output.then((output) => {
					payload.value = output;
					return payload;
				});
				payload.value = output;
				return payload;
			};
		});
		ZodOptional = $constructor("ZodOptional", (inst, def) => {
			$ZodOptional.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
			inst.unwrap = () => inst._zod.def.innerType;
		});
		ZodExactOptional = $constructor("ZodExactOptional", (inst, def) => {
			$ZodExactOptional.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
			inst.unwrap = () => inst._zod.def.innerType;
		});
		ZodNullable = $constructor("ZodNullable", (inst, def) => {
			$ZodNullable.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
			inst.unwrap = () => inst._zod.def.innerType;
		});
		ZodDefault = $constructor("ZodDefault", (inst, def) => {
			$ZodDefault.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
			inst.unwrap = () => inst._zod.def.innerType;
			inst.removeDefault = inst.unwrap;
		});
		ZodPrefault = $constructor("ZodPrefault", (inst, def) => {
			$ZodPrefault.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
			inst.unwrap = () => inst._zod.def.innerType;
		});
		ZodNonOptional = $constructor("ZodNonOptional", (inst, def) => {
			$ZodNonOptional.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
			inst.unwrap = () => inst._zod.def.innerType;
		});
		ZodCatch = $constructor("ZodCatch", (inst, def) => {
			$ZodCatch.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
			inst.unwrap = () => inst._zod.def.innerType;
			inst.removeCatch = inst.unwrap;
		});
		ZodPipe = $constructor("ZodPipe", (inst, def) => {
			$ZodPipe.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
			inst.in = def.in;
			inst.out = def.out;
		});
		ZodPreprocess = $constructor("ZodPreprocess", (inst, def) => {
			ZodPipe.init(inst, def);
			$ZodPreprocess.init(inst, def);
		});
		ZodReadonly = $constructor("ZodReadonly", (inst, def) => {
			$ZodReadonly.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
			inst.unwrap = () => inst._zod.def.innerType;
		});
		ZodCustom = $constructor("ZodCustom", (inst, def) => {
			$ZodCustom.init(inst, def);
			ZodType.init(inst, def);
			inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
		});
	}));
	var init_compat = __esmMin((() => {
		init_core();
	}));
	var init_external = __esmMin((() => {
		init_core();
		init_schemas();
		init_checks();
		init_errors();
		init_parse();
		init_compat();
		init_json_schema_processors();
		init_registries();
		init_util();
		init_schemas$1();
		init_en();
	}));
	var init_zod = __esmMin((() => {
		init_external();
		init_external();
	}));
	function expression(source) {
		let known = expressions.get(source);
		if (!known) expressions.set(source, known = new RegExp(source, "iu"));
		return known;
	}
	var fields, ruleFields, ruleFieldNames, rowFieldNames, plain$1, expressions, literal$1, search, operators, ruleOperators, ruleOperatorNames;
	var init_registry = __esmMin((() => {
		fields = {
			text: {
				kind: "text",
				from: "list",
				label: {
					en: "Anything on the list",
					zh: "列表上的任何内容"
				}
			},
			anywhere: {
				kind: "text",
				from: "fields",
				of: ["text", "post"],
				label: {
					en: "The list or the first post",
					zh: "列表或正文"
				}
			},
			title: {
				kind: "text",
				from: "list",
				label: {
					en: "Title",
					zh: "标题"
				}
			},
			post: {
				kind: "text",
				from: "post",
				label: {
					en: "First post",
					zh: "正文"
				}
			},
			region: {
				kind: "text",
				from: "row",
				label: {
					en: "Region",
					zh: "地区"
				}
			},
			author: {
				kind: "text",
				from: "row",
				label: {
					en: "Author",
					zh: "作者"
				}
			},
			board: {
				kind: "text",
				from: "row",
				label: {
					en: "Board",
					zh: "板块"
				}
			},
			replies: {
				kind: "number",
				from: "row",
				label: {
					en: "Replies",
					zh: "回复数"
				}
			}
		};
		ruleFields = fields;
		ruleFieldNames = Object.keys(fields);
		rowFieldNames = ruleFieldNames.filter((name) => fields[name].from === "row");
		plain$1 = (text) => text.normalize("NFKC").replace(/\s+/g, " ").trim();
		expressions = new Map();
		literal$1 = (text) => text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
		search = (text, source) => {
			const match = expression(source).exec(text);
			return match ? [match.index, match.index + match[0].length] : void 0;
		};
		operators = {
			contains: {
				kind: "text",
				label: {
					en: "contains",
					zh: "包含"
				},
				not: {
					en: "does not contain",
					zh: "不包含"
				},
				find: (text, value) => search(text, literal$1(plain$1(value)))
			},
			is: {
				kind: "text",
				label: {
					en: "is exactly",
					zh: "等于"
				},
				not: {
					en: "is not",
					zh: "不等于"
				},
				find: (text, value) => search(text, `^${literal$1(plain$1(value))}$`)
			},
			matches: {
				kind: "text",
				pattern: true,
				label: {
					en: "matches the pattern",
					zh: "符合正则"
				},
				not: {
					en: "does not match the pattern",
					zh: "不符合正则"
				},
				find: search
			},
			">": {
				kind: "number",
				label: {
					en: "more than",
					zh: "多于"
				},
				holds: (number, value) => number > value
			},
			">=": {
				kind: "number",
				label: {
					en: "at least",
					zh: "至少"
				},
				holds: (number, value) => number >= value
			},
			"<": {
				kind: "number",
				label: {
					en: "fewer than",
					zh: "少于"
				},
				holds: (number, value) => number < value
			},
			"<=": {
				kind: "number",
				label: {
					en: "at most",
					zh: "至多"
				},
				holds: (number, value) => number <= value
			},
			"=": {
				kind: "number",
				label: {
					en: "exactly",
					zh: "正好"
				},
				holds: (number, value) => number === value
			}
		};
		ruleOperators = operators;
		ruleOperatorNames = Object.keys(operators);
	}));
	var RuleSyntaxError, fieldList, problems, wrong;
	var init_problems = __esmMin((() => {
		init_registry();
		RuleSyntaxError = class extends Error {
			text;
			at;
			constructor(text, at) {
				super(at === void 0 ? text.en : `${text.en} (at character ${at + 1})`);
				this.text = text;
				this.at = at;
				this.name = "RuleSyntaxError";
			}
		};
		fieldList = ruleFieldNames.join(", ");
		problems = {
			empty: () => ({
				en: "The rule is empty",
				zh: "规则是空的"
			}),
			quote: () => ({
				en: "A quotation mark is not closed",
				zh: "引号没有成对"
			}),
			bracket: () => ({
				en: "A bracket is not closed",
				zh: "括号没有成对"
			}),
			slash: () => ({
				en: "A pattern needs a slash at its end: /…/",
				zh: "正则表达式末尾缺少斜杠：/…/"
			}),
			pattern: (reason) => ({
				en: `This pattern does not work: ${reason}`,
				zh: `正则表达式有误：${reason}`
			}),
			sign: (sign) => ({
				en: `“${sign}” cannot stand here; put words with signs in quotation marks`,
				zh: `这里不能写“${sign}”；带符号的词要加引号`
			}),
			between: (word) => ({
				en: `Before “${word}” there must be “and” or “or”; words with spaces need quotation marks`,
				zh: `“${word}”前面要写 and 或 or；带空格的词要加引号`
			}),
			after: (word) => ({
				en: `Something is missing after “${word}”`,
				zh: `“${word}”后面缺少内容`
			}),
			not: () => ({
				en: "“not” goes before the field: not title contains \"word\"",
				zh: "not 要写在最前面：not title contains \"词\""
			}),
			field: (word) => ({
				en: `“${word}” is not something a rule can look at. Use one of: ${fieldList}`,
				zh: `不认识“${word}”。可以用：${fieldList}`
			}),
			operator: (field, op, use) => ({
				en: `“${op}” does not go with ${field}. Use one of: ${use}`,
				zh: `${field} 不能用“${op}”。可以用：${use}`
			}),
			words: (op) => ({
				en: `“${op}” needs words in quotation marks`,
				zh: `“${op}”后面要写带引号的词`
			}),
			slashes: (op) => ({
				en: `“${op}” needs a pattern between slashes: /…/`,
				zh: `“${op}”后面要写斜杠之间的正则表达式：/…/`
			}),
			number: (op) => ({
				en: `“${op}” needs a number`,
				zh: `“${op}”后面要写数字`
			}),
			form: () => ({
				en: "This is not a condition. Example: title contains \"word\"",
				zh: "这不是一个条件。例如：title contains \"词\""
			})
		};
		wrong = (text, at) => {
			throw new RuleSyntaxError(text, at);
		};
	}));
	var Hooks, Plugins, Jsep, hooks, jsep, stdClassProps, CONDITIONAL_EXP;
	var init_jsep = __esmMin((() => {
		Hooks = class {
			add(name, callback, first) {
				if (typeof arguments[0] != "string") for (let name in arguments[0]) this.add(name, arguments[0][name], arguments[1]);
				else (Array.isArray(name) ? name : [name]).forEach(function(name) {
					this[name] = this[name] || [];
					if (callback) this[name][first ? "unshift" : "push"](callback);
				}, this);
			}
			run(name, env) {
				this[name] = this[name] || [];
				this[name].forEach(function(callback) {
					callback.call(env && env.context ? env.context : env, env);
				});
			}
		};
		Plugins = class {
			constructor(jsep) {
				this.jsep = jsep;
				this.registered = {};
			}
			register(...plugins) {
				plugins.forEach((plugin) => {
					if (typeof plugin !== "object" || !plugin.name || !plugin.init) throw new Error("Invalid JSEP plugin format");
					if (this.registered[plugin.name]) return;
					plugin.init(this.jsep);
					this.registered[plugin.name] = plugin;
				});
			}
		};
		Jsep = class Jsep {
			static get version() {
				return "1.6.0";
			}
			static toString() {
				return "JavaScript Expression Parser (JSEP) v" + Jsep.version;
			}
			static addUnaryOp(op_name) {
				Jsep.max_unop_len = Math.max(op_name.length, Jsep.max_unop_len);
				Jsep.unary_ops[op_name] = 1;
				return Jsep;
			}
			static addBinaryOp(op_name, precedence, isRightAssociative) {
				Jsep.max_binop_len = Math.max(op_name.length, Jsep.max_binop_len);
				Jsep.binary_ops[op_name] = precedence;
				if (isRightAssociative) Jsep.right_associative.add(op_name);
				else Jsep.right_associative.delete(op_name);
				return Jsep;
			}
			static addIdentifierChar(char) {
				Jsep.additional_identifier_chars.add(char);
				return Jsep;
			}
			static addLiteral(literal_name, literal_value) {
				Jsep.literals[literal_name] = literal_value;
				return Jsep;
			}
			static removeUnaryOp(op_name) {
				delete Jsep.unary_ops[op_name];
				if (op_name.length === Jsep.max_unop_len) Jsep.max_unop_len = Jsep.getMaxKeyLen(Jsep.unary_ops);
				return Jsep;
			}
			static removeAllUnaryOps() {
				Jsep.unary_ops = {};
				Jsep.max_unop_len = 0;
				return Jsep;
			}
			static removeIdentifierChar(char) {
				Jsep.additional_identifier_chars.delete(char);
				return Jsep;
			}
			static removeBinaryOp(op_name) {
				delete Jsep.binary_ops[op_name];
				if (op_name.length === Jsep.max_binop_len) Jsep.max_binop_len = Jsep.getMaxKeyLen(Jsep.binary_ops);
				Jsep.right_associative.delete(op_name);
				return Jsep;
			}
			static removeAllBinaryOps() {
				Jsep.binary_ops = {};
				Jsep.max_binop_len = 0;
				return Jsep;
			}
			static removeLiteral(literal_name) {
				delete Jsep.literals[literal_name];
				return Jsep;
			}
			static removeAllLiterals() {
				Jsep.literals = {};
				return Jsep;
			}
			get char() {
				return this.expr.charAt(this.index);
			}
			get code() {
				return this.expr.charCodeAt(this.index);
			}
			constructor(expr) {
				this.expr = expr;
				this.index = 0;
			}
			static parse(expr) {
				return new Jsep(expr).parse();
			}
			static getMaxKeyLen(obj) {
				return Math.max(0, ...Object.keys(obj).map((k) => k.length));
			}
			static isDecimalDigit(ch) {
				return ch >= 48 && ch <= 57;
			}
			static binaryPrecedence(op_val) {
				return Jsep.binary_ops[op_val] || 0;
			}
			static isIdentifierStart(ch) {
				return ch >= 65 && ch <= 90 || ch >= 97 && ch <= 122 || ch >= 128 && !Jsep.binary_ops[String.fromCharCode(ch)] || Jsep.additional_identifier_chars.has(String.fromCharCode(ch));
			}
			static isIdentifierPart(ch) {
				return Jsep.isIdentifierStart(ch) || Jsep.isDecimalDigit(ch);
			}
			throwError(message) {
				const error = new Error(message + " at character " + this.index);
				error.index = this.index;
				error.description = message;
				throw error;
			}
			runHook(name, node) {
				if (Jsep.hooks[name]) {
					const env = {
						context: this,
						node
					};
					Jsep.hooks.run(name, env);
					return env.node;
				}
				return node;
			}
			searchHook(name) {
				if (Jsep.hooks[name]) {
					const env = { context: this };
					Jsep.hooks[name].find(function(callback) {
						callback.call(env.context, env);
						return env.node;
					});
					return env.node;
				}
			}
			gobbleSpaces() {
				let ch = this.code;
				while (ch === Jsep.SPACE_CODE || ch === Jsep.TAB_CODE || ch === Jsep.LF_CODE || ch === Jsep.CR_CODE) ch = this.expr.charCodeAt(++this.index);
				this.runHook("gobble-spaces");
			}
			parse() {
				this.runHook("before-all");
				const nodes = this.gobbleExpressions();
				const node = nodes.length === 1 ? nodes[0] : {
					type: Jsep.COMPOUND,
					body: nodes
				};
				return this.runHook("after-all", node);
			}
			gobbleExpressions(untilICode) {
				let nodes = [], ch_i, node;
				while (this.index < this.expr.length) {
					ch_i = this.code;
					if (ch_i === Jsep.SEMCOL_CODE || ch_i === Jsep.COMMA_CODE) this.index++;
					else if (node = this.gobbleExpression()) nodes.push(node);
					else if (this.index < this.expr.length) {
						if (ch_i === untilICode) break;
						this.throwError("Unexpected \"" + this.char + "\"");
					}
				}
				return nodes;
			}
			gobbleExpression() {
				const node = this.searchHook("gobble-expression") || this.gobbleBinaryExpression();
				this.gobbleSpaces();
				return this.runHook("after-expression", node);
			}
			gobbleBinaryOp() {
				this.gobbleSpaces();
				let to_check = this.expr.substr(this.index, Jsep.max_binop_len);
				let tc_len = to_check.length;
				while (tc_len > 0) {
					if (Jsep.binary_ops.hasOwnProperty(to_check) && (!Jsep.isIdentifierStart(this.code) || this.index + to_check.length < this.expr.length && !Jsep.isIdentifierPart(this.expr.charCodeAt(this.index + to_check.length)))) {
						this.index += tc_len;
						return to_check;
					}
					to_check = to_check.substr(0, --tc_len);
				}
				return false;
			}
			gobbleBinaryExpression() {
				let node, biop, prec, stack, biop_info, left, right, i, cur_biop;
				left = this.gobbleToken();
				if (!left) return left;
				biop = this.gobbleBinaryOp();
				if (!biop) return left;
				biop_info = {
					value: biop,
					prec: Jsep.binaryPrecedence(biop),
					right_a: Jsep.right_associative.has(biop)
				};
				right = this.gobbleToken();
				if (!right) this.throwError("Expected expression after " + biop);
				stack = [
					left,
					biop_info,
					right
				];
				while (biop = this.gobbleBinaryOp()) {
					prec = Jsep.binaryPrecedence(biop);
					if (prec === 0) {
						this.index -= biop.length;
						break;
					}
					biop_info = {
						value: biop,
						prec,
						right_a: Jsep.right_associative.has(biop)
					};
					cur_biop = biop;
					const comparePrev = (prev) => biop_info.right_a && prev.right_a ? prec > prev.prec : prec <= prev.prec;
					while (stack.length > 2 && comparePrev(stack[stack.length - 2])) {
						right = stack.pop();
						biop = stack.pop().value;
						left = stack.pop();
						node = {
							type: Jsep.BINARY_EXP,
							operator: biop,
							left,
							right
						};
						stack.push(node);
					}
					node = this.gobbleToken();
					if (!node) this.throwError("Expected expression after " + cur_biop);
					stack.push(biop_info, node);
				}
				i = stack.length - 1;
				node = stack[i];
				while (i > 1) {
					node = {
						type: Jsep.BINARY_EXP,
						operator: stack[i - 1].value,
						left: stack[i - 2],
						right: node
					};
					i -= 2;
				}
				return node;
			}
			gobbleToken() {
				let ch, to_check, tc_len, node;
				this.gobbleSpaces();
				node = this.searchHook("gobble-token");
				if (node) return this.runHook("after-token", node);
				ch = this.code;
				if (Jsep.isDecimalDigit(ch) || ch === Jsep.PERIOD_CODE) return this.gobbleNumericLiteral();
				if (ch === Jsep.SQUOTE_CODE || ch === Jsep.DQUOTE_CODE) node = this.gobbleStringLiteral();
				else if (ch === Jsep.OBRACK_CODE) node = this.gobbleArray();
				else {
					to_check = this.expr.substr(this.index, Jsep.max_unop_len);
					tc_len = to_check.length;
					while (tc_len > 0) {
						if (Jsep.unary_ops.hasOwnProperty(to_check) && (!Jsep.isIdentifierStart(this.code) || this.index + to_check.length < this.expr.length && !Jsep.isIdentifierPart(this.expr.charCodeAt(this.index + to_check.length)))) {
							this.index += tc_len;
							const argument = this.gobbleToken();
							if (!argument) this.throwError("missing unaryOp argument");
							return this.runHook("after-token", {
								type: Jsep.UNARY_EXP,
								operator: to_check,
								argument,
								prefix: true
							});
						}
						to_check = to_check.substr(0, --tc_len);
					}
					if (Jsep.isIdentifierStart(ch)) {
						node = this.gobbleIdentifier();
						if (Jsep.literals.hasOwnProperty(node.name)) node = {
							type: Jsep.LITERAL,
							value: Jsep.literals[node.name],
							raw: node.name
						};
						else if (node.name === Jsep.this_str) node = { type: Jsep.THIS_EXP };
					} else if (ch === Jsep.OPAREN_CODE) node = this.gobbleGroup();
				}
				if (!node) return this.runHook("after-token", false);
				node = this.gobbleTokenProperty(node);
				return this.runHook("after-token", node);
			}
			gobbleTokenProperty(node) {
				this.gobbleSpaces();
				let ch = this.code;
				while (ch === Jsep.PERIOD_CODE || ch === Jsep.OBRACK_CODE || ch === Jsep.OPAREN_CODE || ch === Jsep.QUMARK_CODE) {
					let optional;
					if (ch === Jsep.QUMARK_CODE) {
						if (this.expr.charCodeAt(this.index + 1) !== Jsep.PERIOD_CODE) break;
						optional = true;
						this.index += 2;
						this.gobbleSpaces();
						ch = this.code;
					}
					this.index++;
					if (ch === Jsep.OBRACK_CODE) {
						node = {
							type: Jsep.MEMBER_EXP,
							computed: true,
							object: node,
							property: this.gobbleExpression()
						};
						if (!node.property) this.throwError("Unexpected \"" + this.char + "\"");
						this.gobbleSpaces();
						ch = this.code;
						if (ch !== Jsep.CBRACK_CODE) this.throwError("Unclosed [");
						this.index++;
					} else if (ch === Jsep.OPAREN_CODE) node = {
						type: Jsep.CALL_EXP,
						"arguments": this.gobbleArguments(Jsep.CPAREN_CODE),
						callee: node
					};
					else if (ch === Jsep.PERIOD_CODE || optional) {
						if (optional) this.index--;
						this.gobbleSpaces();
						node = {
							type: Jsep.MEMBER_EXP,
							computed: false,
							object: node,
							property: this.gobbleIdentifier()
						};
					}
					if (optional) node.optional = true;
					this.gobbleSpaces();
					ch = this.code;
				}
				return node;
			}
			gobbleNumericLiteral() {
				let number = "", ch, chCode;
				while (Jsep.isDecimalDigit(this.code)) number += this.expr.charAt(this.index++);
				if (this.code === Jsep.PERIOD_CODE) {
					number += this.expr.charAt(this.index++);
					while (Jsep.isDecimalDigit(this.code)) number += this.expr.charAt(this.index++);
				}
				ch = this.char;
				if (ch === "e" || ch === "E") {
					number += this.expr.charAt(this.index++);
					ch = this.char;
					if (ch === "+" || ch === "-") number += this.expr.charAt(this.index++);
					while (Jsep.isDecimalDigit(this.code)) number += this.expr.charAt(this.index++);
					if (!Jsep.isDecimalDigit(this.expr.charCodeAt(this.index - 1))) this.throwError("Expected exponent (" + number + this.char + ")");
				}
				chCode = this.code;
				if (Jsep.isIdentifierStart(chCode)) this.throwError("Variable names cannot start with a number (" + number + this.char + ")");
				else if (chCode === Jsep.PERIOD_CODE || number.length === 1 && number.charCodeAt(0) === Jsep.PERIOD_CODE) this.throwError("Unexpected period");
				return {
					type: Jsep.LITERAL,
					value: parseFloat(number),
					raw: number
				};
			}
			gobbleStringLiteral() {
				let str = "";
				const startIndex = this.index;
				const quote = this.expr.charAt(this.index++);
				let closed = false;
				while (this.index < this.expr.length) {
					let ch = this.expr.charAt(this.index++);
					if (ch === quote) {
						closed = true;
						break;
					} else if (ch === "\\") {
						ch = this.expr.charAt(this.index++);
						switch (ch) {
							case "n":
								str += "\n";
								break;
							case "r":
								str += "\r";
								break;
							case "t":
								str += "	";
								break;
							case "b":
								str += "\b";
								break;
							case "f":
								str += "\f";
								break;
							case "v":
								str += "\v";
								break;
							default: str += ch;
						}
					} else str += ch;
				}
				if (!closed) this.throwError("Unclosed quote after \"" + str + "\"");
				return {
					type: Jsep.LITERAL,
					value: str,
					raw: this.expr.substring(startIndex, this.index)
				};
			}
			gobbleIdentifier() {
				let ch = this.code, start = this.index;
				if (Jsep.isIdentifierStart(ch)) this.index++;
				else this.throwError("Unexpected " + this.char);
				while (this.index < this.expr.length) {
					ch = this.code;
					if (Jsep.isIdentifierPart(ch)) this.index++;
					else break;
				}
				return {
					type: Jsep.IDENTIFIER,
					name: this.expr.slice(start, this.index)
				};
			}
			gobbleArguments(termination) {
				const args = [];
				let closed = false;
				let separator_count = 0;
				while (this.index < this.expr.length) {
					this.gobbleSpaces();
					let ch_i = this.code;
					if (ch_i === termination) {
						closed = true;
						this.index++;
						if (termination === Jsep.CPAREN_CODE && separator_count && separator_count >= args.length) this.throwError("Unexpected token " + String.fromCharCode(termination));
						break;
					} else if (ch_i === Jsep.COMMA_CODE) {
						this.index++;
						separator_count++;
						if (separator_count !== args.length) {
							if (termination === Jsep.CPAREN_CODE) this.throwError("Unexpected token ,");
							else if (termination === Jsep.CBRACK_CODE) for (let arg = args.length; arg < separator_count; arg++) args.push(null);
						}
					} else if (args.length !== separator_count && separator_count !== 0) this.throwError("Expected comma");
					else {
						const node = this.gobbleExpression();
						if (!node || node.type === Jsep.COMPOUND) this.throwError("Expected comma");
						args.push(node);
					}
				}
				if (!closed) this.throwError("Expected " + String.fromCharCode(termination));
				return args;
			}
			gobbleGroup() {
				this.index++;
				let nodes = this.gobbleExpressions(Jsep.CPAREN_CODE);
				if (this.code === Jsep.CPAREN_CODE) {
					this.index++;
					if (nodes.length === 1) return nodes[0];
					else if (!nodes.length) return false;
					else return {
						type: Jsep.SEQUENCE_EXP,
						expressions: nodes
					};
				} else this.throwError("Unclosed (");
			}
			gobbleArray() {
				this.index++;
				return {
					type: Jsep.ARRAY_EXP,
					elements: this.gobbleArguments(Jsep.CBRACK_CODE)
				};
			}
		};
		hooks = new Hooks();
		Object.assign(Jsep, {
			hooks,
			plugins: new Plugins(Jsep),
			COMPOUND: "Compound",
			SEQUENCE_EXP: "SequenceExpression",
			IDENTIFIER: "Identifier",
			MEMBER_EXP: "MemberExpression",
			LITERAL: "Literal",
			THIS_EXP: "ThisExpression",
			CALL_EXP: "CallExpression",
			UNARY_EXP: "UnaryExpression",
			BINARY_EXP: "BinaryExpression",
			ARRAY_EXP: "ArrayExpression",
			TAB_CODE: 9,
			LF_CODE: 10,
			CR_CODE: 13,
			SPACE_CODE: 32,
			PERIOD_CODE: 46,
			COMMA_CODE: 44,
			SQUOTE_CODE: 39,
			DQUOTE_CODE: 34,
			OPAREN_CODE: 40,
			CPAREN_CODE: 41,
			OBRACK_CODE: 91,
			CBRACK_CODE: 93,
			QUMARK_CODE: 63,
			SEMCOL_CODE: 59,
			COLON_CODE: 58,
			unary_ops: {
				"-": 1,
				"!": 1,
				"~": 1,
				"+": 1
			},
			binary_ops: {
				"||": 1,
				"??": 1,
				"&&": 2,
				"|": 3,
				"^": 4,
				"&": 5,
				"==": 6,
				"!=": 6,
				"===": 6,
				"!==": 6,
				"<": 7,
				">": 7,
				"<=": 7,
				">=": 7,
				"<<": 8,
				">>": 8,
				">>>": 8,
				"+": 9,
				"-": 9,
				"*": 10,
				"/": 10,
				"%": 10,
				"**": 11
			},
			right_associative: new Set(["**"]),
			additional_identifier_chars: new Set(["$", "_"]),
			literals: {
				"true": true,
				"false": false,
				"null": null
			},
			this_str: "this"
		});
		Jsep.max_unop_len = Jsep.getMaxKeyLen(Jsep.unary_ops);
		Jsep.max_binop_len = Jsep.getMaxKeyLen(Jsep.binary_ops);
		jsep = (expr) => new Jsep(expr).parse();
		stdClassProps = Object.getOwnPropertyNames(class Test {});
		Object.getOwnPropertyNames(Jsep).filter((prop) => !stdClassProps.includes(prop) && jsep[prop] === void 0).forEach((m) => {
			jsep[m] = Jsep[m];
		});
		jsep.Jsep = Jsep;
		CONDITIONAL_EXP = "ConditionalExpression";
		jsep.plugins.register({
			name: "ternary",
			init(jsep) {
				jsep.hooks.add("after-expression", function gobbleTernary(env) {
					if (env.node && this.code === jsep.QUMARK_CODE) {
						this.index++;
						const test = env.node;
						const consequent = this.gobbleExpression();
						if (!consequent) this.throwError("Expected expression");
						this.gobbleSpaces();
						if (this.code === jsep.COLON_CODE) {
							this.index++;
							const alternate = this.gobbleExpression();
							if (!alternate) this.throwError("Expected expression");
							env.node = {
								type: CONDITIONAL_EXP,
								test,
								consequent,
								alternate
							};
							if (test.operator && jsep.binary_ops[test.operator] <= .9) {
								let newTest = test;
								while (newTest.right.operator && jsep.binary_ops[newTest.right.operator] <= .9) newTest = newTest.right;
								env.node.test = newTest.right;
								newTest.right = env.node;
								env.node = test;
							}
						} else this.throwError("Expected :");
					}
				});
			}
		});
	}));
	var FSLASH_CODE, BSLASH_CODE, index;
	var init_dist = __esmMin((() => {
		FSLASH_CODE = 47;
		BSLASH_CODE = 92;
		index = {
			name: "regex",
			init(jsep) {
				jsep.hooks.add("gobble-token", function gobbleRegexLiteral(env) {
					if (this.code === FSLASH_CODE) {
						const patternIndex = ++this.index;
						let inCharSet = false;
						while (this.index < this.expr.length) {
							if (this.code === FSLASH_CODE && !inCharSet) {
								const pattern = this.expr.slice(patternIndex, this.index);
								let flags = "";
								while (++this.index < this.expr.length) {
									const code = this.code;
									if (code >= 97 && code <= 122 || code >= 65 && code <= 90 || code >= 48 && code <= 57) flags += this.char;
									else break;
								}
								let value;
								try {
									value = new RegExp(pattern, flags);
								} catch (e) {
									this.throwError(e.message);
								}
								env.node = {
									type: jsep.LITERAL,
									value,
									raw: this.expr.slice(patternIndex - 1, this.index)
								};
								env.node = this.gobbleTokenProperty(env.node);
								return env.node;
							}
							if (this.code === jsep.OBRACK_CODE) inCharSet = true;
							else if (inCharSet && this.code === jsep.CBRACK_CODE) inCharSet = false;
							this.index += this.code === BSLASH_CODE ? 2 : 1;
						}
						this.throwError("Unclosed Regex");
					}
				});
			}
		};
	}));
	function withPlainSigns(text) {
		let plain = "";
		let end = "", inSet = false;
		for (let index = 0; index < text.length; index++) {
			const sign = text[index];
			if (!end) {
				if ("\"'/“".includes(sign)) end = sign === "“" ? "”" : sign;
				plain += SIGNS[sign] ?? sign;
			} else if (sign === "\\" && end !== "”") plain += text.slice(index, ++index + 1);
			else if (sign === end && !inSet) {
				plain += SIGNS[sign] ?? sign;
				end = "";
			} else {
				if (end === "/") inSet = sign === "[" || inSet && sign !== "]";
				plain += end === "”" && (sign === "\"" || sign === "\\") ? `\\${sign}` : sign;
			}
		}
		return plain;
	}
	function own(node) {
		const expression = node;
		switch (expression?.type) {
			case "BinaryExpression": {
				const [op, left, right] = [
					expression.operator,
					own(expression.left),
					own(expression.right)
				];
				return /^(?:and|or)$/i.test(op) ? {
					type: op.toLowerCase(),
					left,
					right
				} : {
					type: "compare",
					op,
					left,
					right
				};
			}
			case "UnaryExpression": return {
				type: "not",
				of: own(expression.argument)
			};
			case "ArrayExpression": return {
				type: "list",
				items: expression.elements.map(own)
			};
			case "Identifier": return {
				type: "name",
				value: expression.name,
				raw: expression.name
			};
			case "Literal": {
				const { value, raw } = expression;
				if (value instanceof RegExp) return {
					type: "pattern",
					value: value.source,
					raw
				};
				return {
					type: typeof value === "number" ? "number" : "text",
					value: String(value),
					raw
				};
			}
			case "Compound": return {
				type: "run",
				parts: expression.body.map(own)
			};
			default: return { type: "other" };
		}
	}
	function explain({ message, index }) {
		const said = message.replace(/ at character \d+$/, "");
		if (/^Unclosed quote/.test(said)) return wrong(problems.quote(), index);
		if (/^Unclosed Regex/.test(said)) return wrong(problems.slash(), index);
		if (/^(?:Unclosed|Expected [\])])/.test(said)) return wrong(problems.bracket(), index);
		if (/regular expression/.test(said)) return wrong(problems.pattern(said));
		const missing = /^(?:Expected expression after |Missing unaryOp argument)(.*)$/.exec(said);
		if (missing) return wrong(problems.after(missing[1] || "not"), index);
		const sign = /^Unexpected "?(.+?)"?$/.exec(said) ?? /^Variable names cannot start with a number \((.+?)\)?$/.exec(said);
		return wrong(sign ? problems.sign(sign[1]) : problems.form(), index);
	}
	function parseExpression(text) {
		let tree;
		try {
			tree = jsep(withPlainSigns(text));
		} catch (error) {
			return explain(error);
		}
		return own(tree);
	}
	var OR, AND, COMPARE, SIGNS;
	var init_parser = __esmMin((() => {
		init_jsep();
		init_dist();
		init_problems();
		init_registry();
		OR = 1, AND = 2, COMPARE = 6;
		jsep.plugins.register(index);
		jsep.removeAllBinaryOps();
		jsep.removeAllUnaryOps();
		jsep.removeAllLiterals();
		for (const [words, strength] of [
			[["or", "OR"], OR],
			[["and", "AND"], AND],
			[ruleOperatorNames, COMPARE]
		]) for (const word of words) jsep.addBinaryOp(word, strength);
		for (const word of ["not", "NOT"]) jsep.addUnaryOp(word);
		SIGNS = {
			"（": "(",
			"）": ")",
			"【": "[",
			"】": "]",
			"，": ",",
			"、": ",",
			"＞": ">",
			"＜": "<",
			"＝": "=",
			"　": " ",
			"“": "\"",
			"”": "\""
		};
	}));
	function group(kind, nodes) {
		const parts = nodes.flatMap((node) => kind in node ? node[kind] : [node]);
		return parts.length === 1 ? parts[0] : { [kind]: parts };
	}
	function valueFor(op, text) {
		const operator = ruleOperators[op];
		if (operator.kind === "number") return text.trim() && Number.isFinite(Number(text)) ? Number(text) : wrong(problems.number(op));
		if (!text.trim()) return wrong(problems.words(op));
		if (operator.pattern) try {
			expression(text);
		} catch (error) {
			return wrong(problems.pattern(error instanceof Error ? error.message : String(error)));
		}
		return text;
	}
	function readValue(op, item) {
		const operator = ruleOperators[op];
		if (!("value" in item) || operator.kind === "number" && item.type !== "number") return wrong(operator.kind === "number" ? problems.number(op) : problems.words(op));
		if (operator.kind === "text" && !!operator.pattern !== (item.type === "pattern")) return wrong(operator.pattern ? problems.slashes(op) : problems.words(op));
		return valueFor(op, item.type === "number" ? item.raw : item.value);
	}
	function compare$1(field, op, right) {
		if (right.type === "and" || right.type === "or") return group(KINDS[right.type], [compare$1(field, op, right.left), compare$1(field, op, right.right)]);
		if (right.type === "not") return { not: compare$1(field, op, right.of) };
		const values = (right.type === "list" ? right.items : [right]).map((item) => readValue(op, item));
		return values.length ? {
			field,
			op,
			values
		} : wrong(problems.after(op));
	}
	function read$2(node) {
		switch (node.type) {
			case "and":
			case "or": return group(KINDS[node.type], [read$2(node.left), read$2(node.right)]);
			case "not": return { not: read$2(node.of) };
			case "compare": {
				const { op, left, right } = node;
				if (left.type === "not") return { not: read$2({
					...node,
					left: left.of
				}) };
				if (left.type !== "name" || !isOperator(op)) return wrong(problems.form());
				const field = left.value.toLowerCase();
				if (!isField(field)) return wrong(problems.field(left.value));
				const fitting = operatorsFor(field);
				return fitting.includes(op) ? compare$1(field, op, right) : wrong(problems.operator(field, op, fitting.join(", ")));
			}
			case "text":
			case "number":
			case "list": return compare$1("text", "contains", node);
			case "pattern": return compare$1("text", "matches", node);
			case "name": return isField(node.value) || isOperator(node.value) || /^(?:and|or|not)$/i.test(node.value) ? wrong(problems.after(node.value)) : compare$1("text", "contains", node);
			case "run": {
				const { parts } = node;
				if (!parts.length) return wrong(problems.empty());
				if (parts.some((part) => part.type === "not" && part.of.type === "name" && isOperator(part.of.value))) return wrong(problems.not());
				const last = wordOf(parts.at(-1));
				const [first, second] = parts.map(wordOf);
				if (parts.length > 2 && isField(first) && !isOperator(second)) return wrong(problems.operator(first, second, operatorsFor(first).join(", ")));
				return wrong(isOperator(last) || /^(?:and|or)$/i.test(last) ? problems.after(last) : problems.between(second));
			}
			default: return wrong(problems.form());
		}
	}
	function formatRule(node) {
		if ("all" in node) return node.all.map((part) => "any" in part ? `(${formatRule(part)})` : formatRule(part)).join(" and ");
		if ("any" in node) return node.any.map(formatRule).join(" or ");
		if ("not" in node) return "all" in node.not || "any" in node.not ? `not (${formatRule(node.not)})` : `not ${formatRule(node.not)}`;
		const { field, op, values } = node;
		const operator = ruleOperators[op];
		const written = values.map((value) => operator.kind === "number" ? String(value) : operator.pattern ? `/${new RegExp(String(value), "u").source}/` : quoted(String(value)));
		const list = written.length === 1 ? written[0] : `[${written.join(", ")}]`;
		return field === "text" && op === "contains" ? list : `${field} ${op} ${list}`;
	}
	function fieldsOf$1(node) {
		if ("field" in node) return [...ruleFields[node.field].of ?? [node.field]];
		const parts = "all" in node ? node.all : "any" in node ? node.any : [node.not];
		return [...new Set(parts.flatMap(fieldsOf$1))];
	}
	var KINDS, isOperator, isField, wordOf, operatorsFor, parseRule, quoted;
	var init_syntax = __esmMin((() => {
		init_parser();
		init_problems();
		init_registry();
		KINDS = {
			and: "all",
			or: "any"
		};
		isOperator = (word) => Object.hasOwn(ruleOperators, word);
		isField = (word) => Object.hasOwn(ruleFields, word);
		wordOf = (node) => "raw" in node ? node.raw : "left" in node ? wordOf(node.left) : node.type === "not" ? "not" : "…";
		operatorsFor = (field) => ruleOperatorNames.filter((name) => ruleOperators[name].kind === ruleFields[field].kind);
		parseRule = (text) => read$2(parseExpression(text));
		quoted = (text) => `"${text.replace(/\s+/g, " ").replace(/[\\"]/g, "\\$&")}"`;
	}));
	function readCount(text) {
		const match = /(\d[\d,]*(?:\.\d+)?)\s*([km万w])?/i.exec(plain$1(text));
		if (!match) return void 0;
		const scale = {
			k: 1e3,
			m: 1e6,
			w: 1e4,
			万: 1e4
		}[match[2]?.toLowerCase()] ?? 1;
		return Math.round(Number(match[1].replaceAll(",", "")) * scale);
	}
	function around(text, [start, end]) {
		const [from, to] = [start - AROUND, end + AROUND];
		return `${from > 0 ? "…" : ""}${text.slice(Math.max(0, from), to).trim()}${to < text.length ? "…" : ""}`;
	}
	function comparable(facts) {
		return Object.fromEntries(ruleFieldNames.filter((name) => facts[name] !== void 0).map((name) => {
			const value = facts[name];
			return [name, typeof value === "number" ? value : (typeof value === "string" ? [value] : value).map(plain$1)];
		}));
	}
	function compare({ field, op, values }, facts) {
		const { of } = ruleFields[field];
		if (of) return evaluateRule({ any: of.map((part) => ({
			field: part,
			op,
			values
		})) }, facts);
		const known = facts[field];
		const operator = ruleOperators[op];
		if (known === void 0) return { met: void 0 };
		if (operator.kind === "number") return typeof known === "number" && values.some((value) => operator.holds(known, Number(value))) ? {
			met: true,
			text: `${ruleFields[field].label.en.toLowerCase()}: ${known}`
		} : { met: false };
		for (const text of known) for (const value of values) {
			const span = operator.find(text, String(value));
			if (span) return {
				met: true,
				text: around(text, span)
			};
		}
		return { met: false };
	}
	function evaluateRule(node, facts) {
		if ("field" in node) return compare(node, facts);
		if ("not" in node) {
			const { met } = evaluateRule(node.not, facts);
			return { met: met === void 0 ? void 0 : !met };
		}
		const [parts, settles] = "all" in node ? [node.all, false] : [node.any, true];
		const verdicts = parts.map((part) => evaluateRule(part, facts));
		const settled = verdicts.find((verdict) => verdict.met === settles);
		if (settled) return settled;
		if (verdicts.some((verdict) => verdict.met === void 0)) return { met: void 0 };
		return {
			met: !settles,
			text: verdicts.find((verdict) => verdict.text)?.text
		};
	}
	var AROUND;
	var init_match = __esmMin((() => {
		init_registry();
		AROUND = 30;
	}));
	function upgradeRule(rule) {
		if (typeof rule !== "object" || rule === null || ![
			"any",
			"none",
			"look_in",
			"name_zh"
		].some((key) => key in rule)) return rule;
		const { any, none, look_in, name_zh: _, ...rest } = rule;
		const words = (value) => Array.isArray(value) ? value.filter((entry) => typeof entry === "string" && !!entry.trim()) : [];
		if (!words(any).length) return rest;
		const met = (entries) => {
			const pattern = (entry) => /^\/(.+)\/$/.exec(entry)?.[1];
			const patterns = entries.flatMap((entry) => pattern(entry) ?? []), plain = entries.filter((entry) => !pattern(entry));
			const field = PLACES[String(look_in)] ?? PLACES.row;
			return group("any", [...plain.length ? [{
				field,
				op: "contains",
				values: plain
			}] : [], ...patterns.length ? [{
				field,
				op: "matches",
				values: patterns
			}] : []]);
		};
		try {
			return {
				...rest,
				when: formatRule(group("all", [met(words(any)), ...words(none).length ? [{ not: met(words(none)) }] : []]))
			};
		} catch {
			return rest;
		}
	}
	var PLACES;
	var init_upgrade = __esmMin((() => {
		init_syntax();
		PLACES = {
			title: "title",
			row: "text",
			post: "anywhere"
		};
	}));
	var init_rules = __esmMin((() => {
		init_registry();
		init_problems();
		init_syntax();
		init_match();
		init_upgrade();
	}));
	function deepFreeze(value) {
		if (value && typeof value === "object" && !Object.isFrozen(value)) {
			Object.freeze(value);
			for (const child of Object.values(value)) deepFreeze(child);
		}
		return value;
	}
	function normalizeProfile(input, source = "profile") {
		const result = profileSchema.safeParse(input);
		if (!result.success) throw new ConfigError(source, result.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; "));
		return deepFreeze(result.data);
	}
	function resolveProfiles(inputs) {
		const profiles = Object.create(null);
		const aliases = new Map();
		for (const [source, input] of Object.entries(inputs).sort(([a], [b]) => a.localeCompare(b))) {
			const p = normalizeProfile(input, source);
			if (profiles[p.site.id]) throw new ConfigError(source, `Duplicate site.id ${p.site.id}`);
			for (const alias of [
				p.site.id,
				p.site.name,
				...p.site.aliases
			]) {
				const previous = aliases.get(alias.toLowerCase());
				if (previous && previous !== p.site.id) throw new ConfigError(source, `Alias collision: ${alias} (${previous})`);
				aliases.set(alias.toLowerCase(), p.site.id);
			}
			profiles[p.site.id] = p;
		}
		return deepFreeze(profiles);
	}
	var text, origin, path, pattern, template, filenameSchema, runtimeFields, runtimeSchema, runtimeOverrideSchema, routeSchema, layoutSchema, regex, watchFields, watchSchema, watchOverrideSchema, repliesLimits, within$1, repliesFields, repliesSchema, repliesOverrideSchema, hideLimits, ruleText, ruleParts, ruleSchema, ruleListSchema, ruleId, hideFields, hideSchema, hideOverrideSchema, bodyVars, templateBlockSchema, optionBlockSchema, endpoint$1, profileSchema, ConfigError;
	var init_schema = __esmMin((() => {
		init_zod();
		init_rules();
		text = string().min(1);
		origin = url().refine((value) => {
			const u = new URL(value);
			return u.origin === value && u.protocol === "https:";
		}, "Expected an HTTPS origin without path");
		path = text.regex(/^[a-zA-Z_]\w*(\.[a-zA-Z_]\w*)*$/, "Expected a simple property path");
		pattern = text.refine((value) => {
			try {
				new RegExp(value);
				return value.startsWith("^") && value.endsWith("$");
			} catch {
				return false;
			}
		}, "Expected a valid anchored regular expression");
		template = (keys) => text.refine((value) => [...value.matchAll(/\{(\w+)\}/g)].every((m) => keys.includes(m[1])), `Allowed placeholders: ${keys.join(", ")}`);
		filenameSchema = strictObject({
			single: template([
				"title",
				"author",
				"id",
				"date",
				"site"
			]),
			batch_item: template([
				"title",
				"author",
				"id",
				"date",
				"site",
				"index"
			]),
			batch: template([
				"site",
				"type",
				"id",
				"date",
				"tagname"
			])
		});
		runtimeFields = {
			poll_ms: number().int().min(100).max(1e4),
			debounce_ms: number().int().min(10).max(2e3),
			timeout_ms: number().int().min(1e3).max(12e4),
			batch_min_ms: number().int().min(0).max(6e5),
			batch_max_ms: number().int().min(0).max(6e5)
		};
		runtimeSchema = strictObject({
			poll_ms: runtimeFields.poll_ms.default(500),
			debounce_ms: runtimeFields.debounce_ms.default(100),
			timeout_ms: runtimeFields.timeout_ms.default(3e4),
			batch_min_ms: runtimeFields.batch_min_ms.optional(),
			batch_max_ms: runtimeFields.batch_max_ms.optional()
		});
		runtimeOverrideSchema = strictObject({
			poll_ms: runtimeFields.poll_ms.optional(),
			debounce_ms: runtimeFields.debounce_ms.optional(),
			timeout_ms: runtimeFields.timeout_ms.optional(),
			batch_min_ms: runtimeFields.batch_min_ms.optional(),
			batch_max_ms: runtimeFields.batch_max_ms.optional()
		});
		routeSchema = strictObject({
			name: text,
			kind: _enum([
				"listing",
				"thread",
				"entry"
			]),
			pattern,
			id_group: number().int().min(1).max(20).optional(),
			id_param: text.optional(),
			query: record$1(string(), string()).optional(),
			origins: array(origin).min(1).optional(),
			query_keys: array(text).optional()
		});
		layoutSchema = strictObject({
			name: text,
			route_names: array(text).default([]),
			root_selector: text,
			row_selector: text,
			link_selector: text,
			title_selector: text.optional(),
			title_attribute: text.optional(),
			exclude_selectors: array(text).default([]),
			empty_selector: text.optional(),
			loading_selector: text.optional(),
			activity_selector: text.optional(),
			activity_attribute: text.optional(),
			fields: partialRecord(_enum(rowFieldNames), strictObject({
				selector: text.optional(),
				attribute: text.optional()
			})).default({})
		});
		regex = text.refine((value) => {
			try {
				new RegExp(value, "iu");
				return true;
			} catch {
				return false;
			}
		}, "Expected a valid regular expression");
		watchFields = {
			enabled: boolean(),
			interval_minutes: number().int().min(15).max(1440),
			max_saves: number().int().min(1).max(20),
			min_new_replies: number().int().min(1).max(1e4)
		};
		watchSchema = strictObject({
			enabled: watchFields.enabled.default(false),
			list_endpoint: template(["base_url"]),
			items: path,
			fields: strictObject({
				id: path,
				title: path,
				replies: path.optional(),
				views: path.optional(),
				likes: path.optional(),
				created: path.optional(),
				tags: path.optional()
			}),
			interval_minutes: watchFields.interval_minutes.default(60),
			max_saves: watchFields.max_saves.default(5),
			min_new_replies: watchFields.min_new_replies.default(20),
			rules: array(strictObject({
				name: text,
				text: regex.optional(),
				min_replies: number().int().min(1).optional(),
				min_views: number().int().min(1).optional(),
				min_likes: number().int().min(1).optional(),
				max_age_hours: number().min(1).optional()
			}).refine((rule) => Object.keys(rule).length > 1, "Needs a condition")).min(1)
		});
		watchOverrideSchema = strictObject({
			enabled: watchFields.enabled.optional(),
			interval_minutes: watchFields.interval_minutes.optional(),
			max_saves: watchFields.max_saves.optional(),
			min_new_replies: watchFields.min_new_replies.optional(),
			rules: watchSchema.shape.rules.optional()
		});
		repliesLimits = {
			max_shown: {
				min: 1,
				max: 50
			},
			refresh_minutes: {
				min: 5,
				max: 1440
			},
			retry_minutes: {
				min: 5,
				max: 1440
			},
			max_pages: {
				min: 1,
				max: 50
			},
			excerpt_length: {
				min: 20,
				max: 2e3
			}
		};
		within$1 = ({ min, max }) => number().int().min(min).max(max);
		repliesFields = {
			enabled: boolean(),
			icon: string().trim().min(1).max(8),
			max_shown: within$1(repliesLimits.max_shown),
			refresh_minutes: within$1(repliesLimits.refresh_minutes),
			retry_minutes: within$1(repliesLimits.retry_minutes),
			max_pages: within$1(repliesLimits.max_pages),
			excerpt_length: within$1(repliesLimits.excerpt_length)
		};
		repliesSchema = strictObject({
			enabled: repliesFields.enabled.default(true),
			icon: repliesFields.icon.default("💬"),
			max_shown: repliesFields.max_shown.default(3),
			refresh_minutes: repliesFields.refresh_minutes.default(10),
			retry_minutes: repliesFields.retry_minutes.default(120),
			max_pages: repliesFields.max_pages.default(5),
			excerpt_length: repliesFields.excerpt_length.default(300),
			account_endpoint: template(["base_url"]).optional(),
			account_field: path.optional(),
			list_endpoint: template([
				"base_url",
				"account",
				"offset",
				"page",
				"page_size",
				"cursor"
			]),
			items: path,
			next_cursor: path.optional(),
			first_cursor: string().default(""),
			fields: strictObject({
				thread_id: path,
				id: path,
				text: path,
				date: path,
				number: path.optional()
			}),
			thread_id_pattern: pattern.refine((value) => /\((?!\?)/.test(value), "Must capture the thread id").optional(),
			text_format: _enum([
				"text",
				"html",
				"bbcode"
			]).default("text"),
			reply_url: template([
				"base_url",
				"thread_id",
				"id",
				"number"
			]),
			page_size: number().int().min(1).max(100)
		});
		repliesOverrideSchema = strictObject(repliesFields).partial();
		hideLimits = {
			max_reads: {
				min: 0,
				max: 100
			},
			retry_minutes: {
				min: 5,
				max: 1440
			}
		};
		ruleText = string().trim().min(1).max(1e4).superRefine((value, ctx) => {
			try {
				parseRule(value);
			} catch (error) {
				ctx.addIssue({
					code: "custom",
					message: error instanceof Error ? error.message : String(error)
				});
			}
		});
		ruleParts = {
			enabled: boolean(),
			name: string().trim().min(1).max(80),
			when: ruleText,
			pages: array(string().trim().min(1).max(200)).max(50)
		};
		ruleSchema = strictObject({
			enabled: ruleParts.enabled.default(true),
			name: ruleParts.name,
			when: ruleParts.when,
			pages: ruleParts.pages.default([])
		});
		ruleListSchema = strictObject({
			markify_rules: literal$2(1),
			rules: array(preprocess(upgradeRule, ruleSchema)).min(1).max(200)
		});
		ruleId = string().regex(/^[a-z0-9][a-z0-9-]*$/, "Expected lower-case letters, digits and dashes");
		hideFields = {
			enabled: boolean(),
			icon: repliesFields.icon,
			max_reads: within$1(hideLimits.max_reads),
			retry_minutes: within$1(hideLimits.retry_minutes)
		};
		hideSchema = strictObject({
			enabled: hideFields.enabled.default(true),
			icon: hideFields.icon.default("🙈"),
			max_reads: hideFields.max_reads.default(30),
			retry_minutes: hideFields.retry_minutes.default(120),
			rules: record$1(ruleId, ruleSchema).default({}),
			post: strictObject({
				endpoint: template(["base_url", "thread_id"]),
				text: path.optional(),
				text_format: _enum([
					"text",
					"html",
					"bbcode"
				]).default("text"),
				keep_length: number().int().min(100).max(2e4).default(4e3),
				keep_days: number().int().min(1).max(365).default(30),
				delay: strictObject({
					min_ms: number().int().min(500).max(6e4),
					max_ms: number().int().min(500).max(6e4)
				}).default({
					min_ms: 1500,
					max_ms: 3e3
				})
			}).optional()
		});
		hideOverrideSchema = strictObject({
			...hideFields,
			rules: record$1(ruleId, preprocess(upgradeRule, strictObject(ruleParts).partial()))
		}).partial();
		bodyVars = [
			"title",
			"author",
			"posted_at",
			"updated_at",
			"downloaded_at",
			"url",
			"views",
			"replies",
			"favorites",
			"frontmatter",
			"date",
			"content",
			"comments",
			"index",
			"delimiter",
			"count",
			"nested",
			"missing",
			"reason",
			"score",
			"id",
			"reply_to",
			"stats",
			"label",
			"value",
			"part"
		];
		templateBlockSchema = strictObject({ template: template(bodyVars) });
		optionBlockSchema = templateBlockSchema.extend({ locked: text.optional() });
		endpoint$1 = template([
			"base_url",
			"topic_id",
			"thread_id",
			"post_id",
			"page",
			"page_size",
			"order",
			"children"
		]);
		profileSchema = strictObject({
			schema_version: literal$2(1),
			engine: _enum([
				"forum-json",
				"discourse-raw",
				"v2ex-api",
				"reddit-json",
				"discuz-html"
			]),
			transport: _enum(["gm", "fetch"]),
			enabled: boolean().default(true),
			site: strictObject({
				id: text.regex(/^[a-z0-9][a-z0-9-]*$/),
				name: text,
				base_url: origin,
				origins: array(origin).min(1),
				aliases: array(text).default([])
			}),
			activation: strictObject({
				matches: array(text).min(1),
				connect: array(text).default([])
			}),
			routes: array(routeSchema).min(1),
			batch: strictObject({
				layouts: array(layoutSchema).default([]),
				label_selector: text.optional(),
				label_attribute: text.optional()
			}).default({ layouts: [] }),
			runtime: runtimeSchema.prefault({}),
			watch: watchSchema.optional(),
			replies: repliesSchema.optional(),
			hide: hideSchema.prefault({}),
			api: strictObject({
				raw_endpoint: endpoint$1.optional(),
				json_endpoint: endpoint$1.optional(),
				thread_endpoint: endpoint$1.optional(),
				posts_endpoint: endpoint$1.optional(),
				html_endpoint: endpoint$1.optional(),
				nested_endpoint: endpoint$1.optional(),
				options_endpoint: endpoint$1.optional(),
				bbcode_tags: array(text).optional(),
				hidden_pattern: pattern.optional(),
				max_pages: number().int().min(1).max(1e3).default(100),
				page_size: number().int().min(1).max(1e3).default(20),
				page_delay: strictObject({
					min_ms: number().min(0).max(6e4).default(100),
					max_ms: number().min(0).max(6e4).default(100),
					jitter: number().min(0).max(1).default(0)
				}).optional(),
				order: _enum([
					"time_asc",
					"time_desc",
					"hot_desc"
				]).optional(),
				content_format: _enum([
					"bbcode",
					"html",
					"markdown"
				]).optional(),
				request: strictObject({
					credentials: boolean().optional(),
					accept: text.optional()
				}).optional(),
				id_extraction: strictObject({ patterns: array(text) }).optional(),
				response: strictObject({
					success_field: path.optional(),
					success_value: union([
						number(),
						string(),
						boolean()
					]).optional(),
					data_field: path.optional(),
					posts_field: path.optional(),
					nested_posts_field: path.optional(),
					message_field: path.optional()
				}).optional(),
				fields: record$1(string(), union([path, record$1(string(), path)])).optional()
			}),
			metadata: strictObject({
				title_cleanup: text.optional(),
				title_selectors: array(text).optional(),
				tags: array(text).optional(),
				source_url: endpoint$1.optional(),
				utc_offset: string().regex(/^[+-]\d{2}:\d{2}$/, "Expected an offset like +08:00").optional()
			}).optional(),
			http: strictObject({
				user_agent: text.optional(),
				challenge_markers: array(text).optional()
			}).optional(),
			page_separator: string().optional(),
			delimiter: string().default("---"),
			frontmatter: templateBlockSchema.optional(),
			document: templateBlockSchema.optional(),
			comment: templateBlockSchema.optional(),
			comments_header: templateBlockSchema.optional(),
			reply: templateBlockSchema.optional(),
			replies_gap: templateBlockSchema.optional(),
			not_included: templateBlockSchema.default({ template: "*Not included: {part} ({reason}).*" }),
			reply_to: templateBlockSchema.optional(),
			option: optionBlockSchema.optional(),
			rating: templateBlockSchema.optional(),
			options: array(strictObject({
				id: text,
				label: text,
				locked: boolean().optional(),
				values: record$1(string(), text).optional()
			})).optional(),
			supplement: templateBlockSchema.optional(),
			snapshot: strictObject({
				post_pattern: pattern.refine((value) => /\((?!\?)/.test(value), "Must capture the post id"),
				volatile: array(pattern).default([]),
				gap_pattern: pattern.optional()
			}).optional(),
			filename: filenameSchema.prefault({
				single: "[{id}] {title}",
				batch_item: "{index} - [{id}] {title}",
				batch: "[{date}] [{site}] [{type}] [{id}] {tagname}"
			})
		}).superRefine((p, ctx) => {
			const fail = (key, message) => ctx.addIssue({
				code: "custom",
				path: key,
				message
			});
			if (!p.site.origins.includes(p.site.base_url)) fail(["site", "origins"], "Must include site.base_url");
			const names = new Set();
			for (const [i, route] of p.routes.entries()) {
				if (names.has(route.name)) fail([
					"routes",
					i,
					"name"
				], "Duplicate route name");
				names.add(route.name);
				if (route.kind === "thread" && !route.id_group && !route.id_param) fail([
					"routes",
					i,
					"id_group"
				], "Thread route requires an ID capture or id_param");
				if (route.origins?.some((o) => !p.site.origins.includes(o))) fail([
					"routes",
					i,
					"origins"
				], "Route origins must belong to site.origins");
			}
			for (const [i, layout] of p.batch.layouts.entries()) if (layout.route_names.some((n) => !names.has(n))) fail([
				"batch",
				"layouts",
				i,
				"route_names"
			], "Unknown route name");
			const required = p.engine === "discourse-raw" ? ["raw_endpoint"] : p.engine === "reddit-json" ? ["thread_endpoint", "json_endpoint"] : p.engine === "discuz-html" ? ["html_endpoint"] : ["thread_endpoint", "posts_endpoint"];
			for (const key of required) if (!p.api[key]) fail(["api", key], `Required for ${p.engine}`);
			if (p.engine === "forum-json") {
				for (const key of [
					"success_field",
					"success_value",
					"data_field",
					"posts_field"
				]) if (p.api.response?.[key] === void 0) fail([
					"api",
					"response",
					key
				], "Required for forum-json");
				for (const key of [
					"title",
					"author",
					"content",
					"posted_at",
					"updated_at",
					"views",
					"replies",
					"favorites"
				]) if (typeof p.api.fields?.[key] !== "string") fail([
					"api",
					"fields",
					key
				], "Required property path for forum-json");
				const post = p.api.fields?.post;
				for (const key of [
					"id",
					"author",
					"content",
					"posted_at"
				]) if (!post || typeof post === "string" || typeof post[key] !== "string") fail([
					"api",
					"fields",
					"post",
					key
				], "Required property path for forum-json");
				if (!p.api.content_format) fail(["api", "content_format"], "Required for forum-json");
				if (!p.metadata?.source_url) fail(["metadata", "source_url"], "Required for forum-json");
				for (const key of [
					"frontmatter",
					"document",
					"comment",
					"comments_header"
				]) if (!p[key]) fail([key], "Required for forum-json");
			}
			if (p.engine !== "discourse-raw" && p.engine !== "discuz-html" && !p.api.thread_endpoint?.includes("{thread_id}")) fail(["api", "thread_endpoint"], "Must include {thread_id}");
			if (p.engine === "discuz-html" && !(p.api.html_endpoint?.includes("{thread_id}") && p.api.html_endpoint.includes("{page}"))) fail(["api", "html_endpoint"], "Must include {thread_id} and {page}");
			if (p.engine === "v2ex-api" && !p.api.posts_endpoint?.includes("{thread_id}")) fail(["api", "posts_endpoint"], "Must include {thread_id}");
			if (p.engine === "reddit-json" && p.api.posts_endpoint && !p.api.posts_endpoint.includes("{children}")) fail(["api", "posts_endpoint"], "Must include {children}");
			if (p.engine === "discourse-raw" && !p.api.raw_endpoint?.includes("{topic_id}")) fail(["api", "raw_endpoint"], "Must include {topic_id}");
			if (p.api.page_delay && p.api.page_delay.min_ms > p.api.page_delay.max_ms) fail(["api", "page_delay"], "min_ms must not exceed max_ms");
			if (p.runtime.batch_min_ms !== void 0 && p.runtime.batch_max_ms !== void 0 && p.runtime.batch_min_ms > p.runtime.batch_max_ms) fail(["runtime", "batch_min_ms"], "Must not exceed batch_max_ms");
			if (p.api.options_endpoint && !p.api.options_endpoint.includes("{thread_id}")) fail(["api", "options_endpoint"], "Must include {thread_id}");
			if (p.api.nested_endpoint && !p.api.nested_endpoint.includes("{post_id}")) fail(["api", "nested_endpoint"], "Must include {post_id}");
			if (p.watch) try {
				if (!p.site.origins.includes(new URL(p.watch.list_endpoint.replace("{base_url}", p.site.base_url)).origin)) fail(["watch", "list_endpoint"], "Must be on one of site.origins");
			} catch {
				fail(["watch", "list_endpoint"], "Invalid endpoint URL");
			}
			const checkEndpoint = (key, endpoint) => {
				if (!endpoint) return;
				try {
					const url = new URL(endpoint.replace("{base_url}", p.site.base_url).replace(/\{\w+\}/g, "1"));
					if (url.protocol !== "https:") fail(key, "Expected an HTTPS endpoint");
					if (!p.site.origins.includes(url.origin) && !p.activation.connect.includes(url.hostname)) fail(["activation", "connect"], `Missing endpoint host ${url.hostname}`);
				} catch {
					fail(key, "Invalid endpoint URL");
				}
			};
			if (p.replies) {
				checkEndpoint(["replies", "account_endpoint"], p.replies.account_endpoint);
				checkEndpoint(["replies", "list_endpoint"], p.replies.list_endpoint);
				if (!p.replies.account_endpoint !== !p.replies.account_field) fail(["replies", "account_field"], "Goes together with account_endpoint");
				if (p.replies.list_endpoint.includes("{account}") && !p.replies.account_endpoint) fail(["replies", "account_endpoint"], "Required for {account}");
				if (p.replies.list_endpoint.includes("{cursor}") !== !!p.replies.next_cursor) fail(["replies", "next_cursor"], "Goes together with {cursor}");
				if (p.replies.reply_url.includes("{number}") && !p.replies.fields.number) fail([
					"replies",
					"fields",
					"number"
				], "Required for {number}");
			}
			checkEndpoint([
				"hide",
				"post",
				"endpoint"
			], p.hide.post?.endpoint);
			if (p.hide.post && !p.hide.post.endpoint.includes("{thread_id}")) fail([
				"hide",
				"post",
				"endpoint"
			], "Must include {thread_id}");
			if (p.hide.post && p.hide.post.delay.min_ms > p.hide.post.delay.max_ms) fail([
				"hide",
				"post",
				"delay"
			], "min_ms must not exceed max_ms");
			for (const key of [
				"raw_endpoint",
				"json_endpoint",
				"thread_endpoint",
				"posts_endpoint",
				"nested_endpoint",
				"options_endpoint",
				"html_endpoint"
			]) checkEndpoint(["api", key], p.api[key]);
		});
		ConfigError = class extends Error {
			source;
			code = "INVALID_CONFIG";
			constructor(source, message) {
				super(`${source}: ${message}`);
				this.source = source;
				this.name = "ConfigError";
			}
		};
	}));
	function mergeHideRules(rules, changes = {}) {
		const merged = Object.entries(changes).map(([id, change]) => [id, {
			...rules[id],
			...change
		}]);
		return {
			...rules,
			...Object.fromEntries(merged.filter(([, rule]) => rule.name !== void 0))
		};
	}
	function parseRuleList(text) {
		let value;
		try {
			value = JSON.parse(text);
		} catch (error) {
			throw new ConfigError("rules", error instanceof Error ? error.message : String(error));
		}
		const parsed = ruleListSchema.safeParse(value);
		if (!parsed.success) throw new ConfigError("rules", parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "));
		return parsed.data.rules;
	}
	function parseUserOverrides(input) {
		const parsed = userOverridesSchema.safeParse(input);
		if (!parsed.success) throw new ConfigError("user overrides", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
		return deepFreeze(parsed.data);
	}
	function resolveProfile(profile, layers = []) {
		let result = structuredClone(profile);
		for (const input of layers) {
			const layer = profileOverrideSchema.parse(input);
			result = {
				...result,
				...layer,
				filename: {
					...result.filename,
					...layer.filename
				},
				runtime: {
					...result.runtime,
					...layer.runtime
				},
				watch: result.watch && {
					...result.watch,
					...layer.watch
				},
				replies: result.replies && {
					...result.replies,
					...layer.replies
				},
				hide: {
					...result.hide,
					...layer.hide,
					rules: mergeHideRules(result.hide.rules, layer.hide?.rules)
				}
			};
		}
		return normalizeProfile(result, profile.site.id);
	}
	function applyUserOverrides(profiles, input, invocation = {}) {
		const overrides = parseUserOverrides(input);
		for (const id of Object.keys(overrides.sites)) if (!Object.hasOwn(profiles, id)) throw new ConfigError(`user overrides.sites.${id}`, "Unknown stable site ID");
		return deepFreeze(Object.fromEntries(Object.entries(profiles).map(([id, p]) => [id, resolveProfile(p, [
			overrides.global,
			overrides.sites[id] ?? {},
			invocation
		])])));
	}
	function resetSiteOverrides(input, siteId) {
		const parsed = parseUserOverrides(input);
		const sites = { ...parsed.sites };
		delete sites[siteId];
		return parseUserOverrides({
			...parsed,
			sites
		});
	}
	function migrateLegacyOverrides(legacy, existing) {
		if (existing !== void 0 && existing !== null) return {
			overrides: parseUserOverrides(existing),
			warnings: []
		};
		const candidate = legacy && typeof legacy === "object" ? legacy.filename : void 0;
		let filename;
		const warnings = [];
		if (candidate !== void 0) {
			const result = filenameSchema.partial().safeParse(candidate);
			if (result.success) {
				filename = {
					...result.data,
					...result.data.single ? { batch_item: result.data.single } : {}
				};
				warnings.push("Legacy filename values preserved; their origin as defaults or user customizations is unknown.");
			} else warnings.push("Legacy filenames failed validation; retained in backup for manual recovery.");
		}
		return {
			overrides: parseUserOverrides({
				schema_version: 1,
				global: filename ? { filename } : {},
				sites: {}
			}),
			backup: structuredClone(legacy),
			warnings
		};
	}
	var profileOverrideSchema, userOverridesSchema, formatRuleList, OVERRIDES_STORAGE_KEY, LEGACY_BACKUP_STORAGE_KEY;
	var init_overrides = __esmMin((() => {
		init_zod();
		init_schema();
		profileOverrideSchema = strictObject({
			enabled: boolean().optional(),
			document: templateBlockSchema.optional(),
			frontmatter: templateBlockSchema.optional(),
			comment: templateBlockSchema.optional(),
			comments_header: templateBlockSchema.optional(),
			reply: templateBlockSchema.optional(),
			replies_gap: templateBlockSchema.optional(),
			reply_to: templateBlockSchema.optional(),
			option: optionBlockSchema.optional(),
			rating: templateBlockSchema.optional(),
			supplement: templateBlockSchema.optional(),
			filename: filenameSchema.partial().optional(),
			runtime: runtimeOverrideSchema.optional(),
			watch: watchOverrideSchema.optional(),
			replies: repliesOverrideSchema.optional(),
			hide: hideOverrideSchema.optional()
		});
		userOverridesSchema = strictObject({
			schema_version: literal$2(1),
			global: profileOverrideSchema.default({}),
			sites: record$1(string(), profileOverrideSchema).default({})
		}).superRefine((overrides, ctx) => {
			for (const [id, rule] of Object.entries(overrides.global.hide?.rules ?? {})) if (rule.name !== void 0 && rule.when === void 0) ctx.addIssue({
				code: "custom",
				path: [
					"global",
					"hide",
					"rules",
					id,
					"when"
				],
				message: "A rule has to say what it looks for"
			});
		});
		formatRuleList = (rules) => JSON.stringify({
			markify_rules: 1,
			rules
		}, null, 2);
		OVERRIDES_STORAGE_KEY = "markify_overrides_v1";
		LEGACY_BACKUP_STORAGE_KEY = "markify_templates_backup_v1";
	}));
	function classifyRoute(input, profile) {
		let url;
		try {
			url = new URL(input);
		} catch {
			return null;
		}
		if (url.username || url.password || !profile.site.origins.includes(url.origin)) return null;
		let rules = compiled.get(profile);
		if (!rules) {
			rules = profile.routes.map((route) => ({
				route,
				regex: new RegExp(route.pattern)
			}));
			compiled.set(profile, rules);
		}
		const matches = [];
		for (const { route, regex } of rules) {
			if (route.origins && !route.origins.includes(url.origin)) continue;
			const match = regex.exec(url.pathname);
			if (!match) continue;
			if (route.query && Object.entries(route.query).some(([key, value]) => url.searchParams.get(key) !== value)) continue;
			const id = route.id_param ? url.searchParams.get(route.id_param) || void 0 : route.id_group ? match[route.id_group] : void 0;
			if (route.kind === "thread" && route.id_param && !(id && /^\d+$/.test(id))) continue;
			if (route.kind === "thread" && !id) throw new Error(`INVALID_ROUTE_CAPTURE: ${profile.site.id}/${route.name}`);
			const query = new URLSearchParams();
			for (const key of [...new Set(route.query_keys ?? url.searchParams.keys())].sort()) for (const value of url.searchParams.getAll(key)) query.append(key, value);
			matches.push({
				profileId: profile.site.id,
				name: route.name,
				kind: route.kind,
				id,
				url,
				key: route.kind === "thread" ? `${profile.site.id}:thread:${id}` : `${profile.site.id}:${route.name}:${url.pathname.replace(/\/$/, "")}?${query}`
			});
		}
		if (matches.length > 1) throw new Error(`AMBIGUOUS_ROUTE: ${profile.site.id}: ${matches.map((m) => m.name).join(", ")}`);
		return matches[0] ?? null;
	}
	function classifyRegistryRoute(input, profiles) {
		const matches = Object.values(profiles).filter((p) => p.enabled).map((p) => classifyRoute(input, p)).filter((m) => m !== null);
		if (matches.length > 1) throw new Error(`AMBIGUOUS_PROFILE: ${matches.map((m) => m.profileId).join(", ")}`);
		return matches[0] ?? null;
	}
	var compiled;
	var init_routes = __esmMin((() => {
		compiled = new WeakMap();
	}));
	var config_exports = __exportAll({ getAdapterConfig: () => getAdapterConfig });
	function getConfig() {
		return cachedConfig;
	}
	function setConfig(config) {
		cachedConfig = deepFreeze({
			...structuredClone(config),
			adapters: resolveProfiles(config.adapters)
		});
	}
	function getAdapterConfig(name) {
		const alias = name.toLowerCase();
		return Object.values(cachedConfig.adapters).find((p) => [
			p.site.id,
			p.site.name,
			...p.site.aliases
		].some((n) => n.toLowerCase() === alias));
	}
	function interpolate(template, vars) {
		return template.replace(/\{(\w+)\}/g, (_, key) => vars[key]?.toString() ?? `{${key}}`);
	}
	var cachedConfig;
	var init_config = __esmMin((() => {
		init_schema();
		init_schema();
		init_overrides();
		init_routes();
		cachedConfig = deepFreeze({ adapters: {} });
	}));
	init_config();
	var ConversionError = class extends Error {
		code;
		details;
		constructor(code, message, details = {}) {
			super(message);
			this.code = code;
			this.details = details;
			this.name = "ConversionError";
		}
	};
	function stopsBatch(error) {
		const code = error?.code;
		return code === "RATE_LIMITED" || code === "CHALLENGE";
	}
	function assertNotAborted(signal) {
		if (signal?.aborted) throw new ConversionError("ABORTED", "Export cancelled");
	}
	function isTagNode(el) {
		return typeof el === "object" && el !== null && "tag" in el;
	}
	function isStringNode(el) {
		return typeof el === "string";
	}
	function keysReduce(obj, reduce, def) {
		return Object.keys(obj).reduce((acc, key) => reduce(acc, key, obj), def);
	}
	function getNodeLength(node) {
		if (isTagNode(node) && Array.isArray(node.content)) return node.content.reduce((count, contentNode) => {
			return count + getNodeLength(contentNode);
		}, 0);
		if (isStringNode(node)) return String(node).length;
		return 0;
	}
	function appendToNode(node, value) {
		if (Array.isArray(node.content)) node.content.push(value);
	}
	function escapeAttrValue(value) {
		return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;").replace(/(javascript|data|vbscript|file):/gi, "$1%3A");
	}
	function attrValue(name, value) {
		switch (typeof value) {
			case "boolean": return value ? `${name}` : "";
			case "number": return `${name}="${value}"`;
			case "string": return `${name}="${escapeAttrValue(value)}"`;
			case "object": return `${name}="${escapeAttrValue(JSON.stringify(value))}"`;
			default: return "";
		}
	}
	function attrsToString(values) {
		if (values == null) return "";
		return keysReduce(values, (arr, key, obj) => [...arr, attrValue(key, obj[key])], [""]).join(" ");
	}
	function getUniqAttr(attrs) {
		return keysReduce(attrs || {}, (res, key, obj) => obj[key] === key ? obj[key] : null, null);
	}
	var getTagAttrs = (tag, params) => {
		const uniqAttr = getUniqAttr(params);
		if (uniqAttr) {
			const tagAttr = attrValue(tag, uniqAttr);
			const attrs = { ...params };
			delete attrs[String(uniqAttr)];
			return `${tagAttr}${attrsToString(attrs)}`;
		}
		return `${tag}${attrsToString(params)}`;
	};
	var toString = (node, openTag, closeTag) => {
		if (isTagNode(node)) return node.toString({
			openTag,
			closeTag
		});
		return String(node);
	};
	var nodeTreeToString = (content, openTag, closeTag) => {
		if (Array.isArray(content)) return content.reduce((r, node) => {
			if (node !== null) return r + toString(node, openTag, closeTag);
			return r;
		}, "");
		if (content) return toString(content, openTag, closeTag);
		return null;
	};
	var TagNode = class TagNode {
		get length() {
			return getNodeLength(this);
		}
		attr(name, value) {
			if (typeof value !== "undefined") this.attrs[name] = value;
			return this.attrs[name];
		}
		append(value) {
			return appendToNode(this, value);
		}
		setStart(value) {
			this.start = value;
		}
		setEnd(value) {
			this.end = value;
		}
		toTagStart({ openTag = "[", closeTag = "]" } = {}) {
			return `${openTag}${getTagAttrs(String(this.tag), this.attrs)}${closeTag}`;
		}
		toTagEnd({ openTag = "[", closeTag = "]" } = {}) {
			return `${openTag}/${this.tag}${closeTag}`;
		}
		toTagNode() {
			return new TagNode(this.tag, this.attrs, this.content, this.start, this.end);
		}
		toString({ openTag = "[", closeTag = "]" } = {}) {
			const content = this.content ? nodeTreeToString(this.content, openTag, closeTag) : "";
			const tagStart = this.toTagStart({
				openTag,
				closeTag
			});
			if (this.content === null || Array.isArray(this.content) && this.content.length === 0) return tagStart;
			return `${tagStart}${content}${this.toTagEnd({
				openTag,
				closeTag
			})}`;
		}
		toJSON() {
			return {
				tag: this.tag,
				attrs: this.attrs,
				content: this.content,
				start: this.start,
				end: this.end
			};
		}
		static create(tag, attrs = {}, content = null, start) {
			return new TagNode(tag, attrs, content, start);
		}
		static isOf(node, type) {
			return node.tag === type;
		}
		constructor(tag, attrs, content, start, end) {
			this.tag = tag;
			this.attrs = attrs;
			this.content = content;
			this.start = start;
			this.end = end;
		}
	};
	var getTokenValue = (token) => {
		if (token && typeof token["v"] !== "undefined") return token["v"];
		return "";
	};
	var getTokenLine = (token) => token && token["l"] || 0;
	var getTokenColumn = (token) => token && token["r"] || 0;
	var getStartPosition = (token) => token && token["s"] || 0;
	var getEndPosition = (token) => token && token["e"] || 0;
	var isTextToken = (token) => {
		if (token && typeof token["t"] !== "undefined") return token["t"] === 5 || token["t"] === 6 || token["t"] === 1;
		return false;
	};
	var isTagToken = (token) => {
		if (token && typeof token["t"] !== "undefined") return token["t"] === 2;
		return false;
	};
	var isTagEnd = (token) => getTokenValue(token).charCodeAt(0) === "/".charCodeAt(0);
	var isTagStart = (token) => !isTagEnd(token);
	var isAttrNameToken = (token) => {
		if (token && typeof token["t"] !== "undefined") return token["t"] === 3;
		return false;
	};
	var isAttrValueToken = (token) => {
		if (token && typeof token["t"] !== "undefined") return token["t"] === 4;
		return false;
	};
	var getTagName = (token) => {
		const value = getTokenValue(token);
		return isTagEnd(token) ? value.slice(1) : value;
	};
	var tokenToText = (token, openTag = "[", closeTag = "]") => {
		let text = openTag;
		text += getTokenValue(token);
		text += closeTag;
		return text;
	};
	var Token = class {
		get type() {
			return this["t"];
		}
		isEmpty() {
			return this["t"] === 0 || isNaN(this["t"]);
		}
		isText() {
			return isTextToken(this);
		}
		isTag() {
			return isTagToken(this);
		}
		isAttrName() {
			return isAttrNameToken(this);
		}
		isAttrValue() {
			return isAttrValueToken(this);
		}
		isStart() {
			return isTagStart(this);
		}
		isEnd() {
			return isTagEnd(this);
		}
		getName() {
			return getTagName(this);
		}
		getValue() {
			return getTokenValue(this);
		}
		getLine() {
			return getTokenLine(this);
		}
		getColumn() {
			return getTokenColumn(this);
		}
		getStart() {
			return getStartPosition(this);
		}
		getEnd() {
			return getEndPosition(this);
		}
		toString({ openTag = "[", closeTag = "]" } = {}) {
			return tokenToText(this, openTag, closeTag);
		}
		constructor(type, value, row = 0, col = 0, start = 0, end = 0) {
			this["l"] = row;
			this["r"] = col;
			this["t"] = type || 0;
			this["v"] = String(value);
			this["s"] = start;
			this["e"] = end;
		}
	};
	var CharGrabber = class {
		skip(num = 1, silent) {
			this.c.pos += num;
			if (this.o && this.o.onSkip && !silent) this.o.onSkip();
		}
		hasNext() {
			return this.c.len > this.c.pos;
		}
		getCurr() {
			if (typeof this.s[this.c.pos] === "undefined") return "";
			return this.s[this.c.pos];
		}
		getPos() {
			return this.c.pos;
		}
		getLength() {
			return this.c.len;
		}
		getRest() {
			return this.s.substring(this.c.pos);
		}
		getNext() {
			const nextPos = this.c.pos + 1;
			return nextPos <= this.s.length - 1 ? this.s[nextPos] : null;
		}
		getPrev() {
			const prevPos = this.c.pos - 1;
			if (typeof this.s[prevPos] === "undefined") return null;
			return this.s[prevPos];
		}
		isLast() {
			return this.c.pos === this.c.len;
		}
		includes(val) {
			return this.s.indexOf(val, this.c.pos) >= 0;
		}
		grabWhile(condition, silent) {
			let start = 0;
			if (this.hasNext()) {
				start = this.c.pos;
				while (this.hasNext() && condition(this.getCurr())) this.skip(1, silent);
			}
			return this.s.substring(start, this.c.pos);
		}
		grabN(num = 0) {
			return this.s.substring(this.c.pos, this.c.pos + num);
		}
		substrUntilChar(char) {
			const { pos } = this.c;
			const idx = this.s.indexOf(char, pos);
			return idx >= 0 ? this.s.substring(pos, idx) : "";
		}
		constructor(source, options = {}) {
			this.s = source;
			this.c = {
				pos: 0,
				len: source.length
			};
			this.o = options;
		}
	};
	var createCharGrabber = (source, options) => new CharGrabber(source, options);
	var trimChar = (str, charToRemove) => {
		while (str.charAt(0) === charToRemove) str = str.substring(1);
		while (str.charAt(str.length - 1) === charToRemove) str = str.substring(0, str.length - 1);
		return str;
	};
	var unquote = (str) => str.replace("\\\"", "\"");
	var EM = "!";
	function createTokenOfType(type, value, r = 0, cl = 0, p = 0, e = 0) {
		return new Token(type, value, r, cl, p, e);
	}
	var STATE_WORD = 0;
	var STATE_TAG = 1;
	var STATE_TAG_ATTRS = 2;
	var TAG_STATE_NAME = 0;
	var TAG_STATE_ATTR = 1;
	var TAG_STATE_VALUE = 2;
	var WHITESPACES = [" ", "	"];
	var SPECIAL_CHARS = [
		"=",
		" ",
		"	"
	];
	var END_POS_OFFSET = 2;
	var isWhiteSpace = (char) => WHITESPACES.indexOf(char) >= 0;
	var isEscapeChar = (char) => char === "\\";
	var isSpecialChar = (char) => SPECIAL_CHARS.indexOf(char) >= 0;
	var isNewLine = (char) => char === "\n";
	var unq = (val) => unquote(trimChar(val, "\""));
	function createLexer(buffer, options = {}) {
		let row = 0;
		let prevCol = 0;
		let col = 0;
		let tokenIndex = -1;
		let stateMode = STATE_WORD;
		let tagMode = TAG_STATE_NAME;
		let contextFreeTag = "";
		const tokens = new Array(Math.floor(buffer.length));
		const openTag = options.openTag || "[";
		const closeTag = options.closeTag || "]";
		const escapeTags = !!options.enableEscapeTags;
		const contextFreeTags = (options.contextFreeTags || []).filter(Boolean).map((tag) => tag.toLowerCase());
		const caseFreeTags = options.caseFreeTags || false;
		const nestedMap = new Map();
		const onToken = options.onToken || (() => {});
		const RESERVED_CHARS = [
			closeTag,
			openTag,
			"\"",
			"\\",
			" ",
			"	",
			"=",
			"\n",
			EM
		];
		const NOT_CHAR_TOKENS = [
			openTag,
			" ",
			"	",
			"\n"
		];
		const isCharReserved = (char) => RESERVED_CHARS.indexOf(char) >= 0;
		const isCharToken = (char) => NOT_CHAR_TOKENS.indexOf(char) === -1;
		const isEscapableChar = (char) => char === openTag || char === closeTag || char === "\\";
		const onSkip = () => {
			col++;
		};
		const setupContextFreeTag = (name, isClosingTag) => {
			if (contextFreeTag !== "" && isClosingTag) contextFreeTag = "";
			const tagName = name.toLowerCase();
			if (contextFreeTag === "" && isTokenNested(name) && contextFreeTags.includes(tagName)) contextFreeTag = tagName;
		};
		const toEndTag = (tagName) => `${openTag}/${tagName}${closeTag}`;
		const chars = createCharGrabber(buffer, { onSkip });
		function emitToken(type, value, startPos, endPos) {
			const token = createTokenOfType(type, value, row, prevCol, startPos, endPos);
			onToken(token);
			prevCol = col;
			tokenIndex += 1;
			tokens[tokenIndex] = token;
		}
		function nextTagState(tagChars, isSingleValueTag, masterStartPos) {
			if (tagMode === TAG_STATE_ATTR) {
				const validAttrName = (char) => !(char === "=" || isWhiteSpace(char));
				const name = tagChars.grabWhile(validAttrName);
				const isEnd = tagChars.isLast();
				const isValue = tagChars.getCurr() !== "=";
				tagChars.skip();
				if (isEnd || isValue) emitToken(4, unq(name));
				else emitToken(3, name);
				if (isEnd) return TAG_STATE_NAME;
				if (isValue) return TAG_STATE_ATTR;
				return TAG_STATE_VALUE;
			}
			if (tagMode === TAG_STATE_VALUE) {
				let stateSpecial = false;
				const validAttrValue = (char) => {
					const isQM = char === "\"";
					const prevChar = tagChars.getPrev();
					const nextChar = tagChars.getNext();
					const isPrevSLASH = prevChar === "\\";
					const isNextEQ = nextChar === "=";
					const isWS = isWhiteSpace(char);
					const isNextWS = !!nextChar && isWhiteSpace(nextChar);
					if (stateSpecial && isSpecialChar(char)) return true;
					if (isQM && !isPrevSLASH) {
						stateSpecial = !stateSpecial;
						if (!stateSpecial && !(isNextEQ || isNextWS)) return false;
					}
					if (!isSingleValueTag) return !isWS;
					return true;
				};
				const name = tagChars.grabWhile(validAttrValue);
				tagChars.skip();
				emitToken(4, unq(name));
				if (tagChars.getPrev() === "\"") prevCol++;
				if (tagChars.isLast()) return TAG_STATE_NAME;
				return TAG_STATE_ATTR;
			}
			const start = masterStartPos + tagChars.getPos() - 1;
			const validName = (char) => !(char === "=" || isWhiteSpace(char) || tagChars.isLast());
			const name = tagChars.grabWhile(validName);
			emitToken(2, name, start, masterStartPos + tagChars.getLength() + 1);
			setupContextFreeTag(name);
			tagChars.skip();
			prevCol++;
			if (isSingleValueTag) return TAG_STATE_VALUE;
			return tagChars.includes("=") ? TAG_STATE_ATTR : TAG_STATE_VALUE;
		}
		function stateTag() {
			const currChar = chars.getCurr();
			const nextChar = chars.getNext();
			const isNextCharReserved = Boolean(nextChar && isCharReserved(nextChar));
			chars.skip();
			const substr = chars.substrUntilChar(closeTag);
			const hasInvalidChars = substr.length === 0 || substr.indexOf(openTag) >= 0;
			const isLastChar = chars.isLast();
			const isSpaceRestricted = substr.indexOf(" ") >= 0 && options.whitespaceInTags === false;
			if (isNextCharReserved || hasInvalidChars || isLastChar || isSpaceRestricted) {
				emitToken(1, currChar);
				return STATE_WORD;
			}
			const isNoAttrsInTag = substr.indexOf("=") === -1;
			const isClosingTag = substr[0] === "/";
			if (isNoAttrsInTag || isClosingTag) {
				const startPos = chars.getPos() - 1;
				const name = chars.grabWhile((char) => char !== closeTag);
				const endPos = startPos + name.length + END_POS_OFFSET;
				chars.skip();
				emitToken(2, name, startPos, endPos);
				setupContextFreeTag(name, isClosingTag);
				return STATE_WORD;
			}
			return STATE_TAG_ATTRS;
		}
		function stateAttrs() {
			const startPos = chars.getPos();
			const tagStr = chars.grabWhile((char) => char !== closeTag, true);
			const tagGrabber = createCharGrabber(tagStr, { onSkip });
			const tagName = tagStr.split("=")[0];
			const isEndTag = tagName[0] === "/";
			const isSingleAttrTag = tagName.indexOf(" ") === -1;
			const isSingleValueTag = !isEndTag && isSingleAttrTag;
			tagMode = TAG_STATE_NAME;
			while (tagGrabber.hasNext()) tagMode = nextTagState(tagGrabber, isSingleValueTag, startPos);
			chars.skip();
			return STATE_WORD;
		}
		function stateWord() {
			if (isNewLine(chars.getCurr())) {
				emitToken(6, chars.getCurr());
				chars.skip();
				col = 0;
				prevCol = 0;
				row++;
				return STATE_WORD;
			}
			if (isWhiteSpace(chars.getCurr())) {
				emitToken(5, chars.grabWhile(isWhiteSpace));
				return STATE_WORD;
			}
			if (chars.getCurr() === openTag) {
				if (contextFreeTag) {
					const fullTagName = toEndTag(contextFreeTag);
					if (chars.grabN(fullTagName.length).toLowerCase() === fullTagName.toLowerCase()) return STATE_TAG;
				} else if (chars.includes(closeTag)) return STATE_TAG;
				emitToken(1, chars.getCurr());
				chars.skip();
				prevCol++;
				return STATE_WORD;
			}
			if (escapeTags) {
				if (isEscapeChar(chars.getCurr())) {
					const currChar = chars.getCurr();
					const nextChar = chars.getNext();
					chars.skip();
					if (nextChar && isEscapableChar(nextChar)) {
						chars.skip();
						emitToken(1, nextChar);
						return STATE_WORD;
					}
					emitToken(1, currChar);
					return STATE_WORD;
				}
				const isChar = (char) => isCharToken(char) && !isEscapeChar(char);
				emitToken(1, chars.grabWhile(isChar));
				return STATE_WORD;
			}
			emitToken(1, chars.grabWhile(isCharToken));
			return STATE_WORD;
		}
		function tokenize() {
			stateMode = STATE_WORD;
			while (chars.hasNext()) switch (stateMode) {
				case STATE_TAG:
					stateMode = stateTag();
					break;
				case STATE_TAG_ATTRS:
					stateMode = stateAttrs();
					break;
				case STATE_WORD:
				default: stateMode = stateWord();
			}
			tokens.length = tokenIndex + 1;
			return tokens;
		}
		function isTokenNested(tokenValue) {
			const value = toEndTag(tokenValue);
			if (nestedMap.has(value)) return !!nestedMap.get(value);
			else {
				const buf = caseFreeTags ? buffer.toLowerCase() : buffer;
				const val = caseFreeTags ? value.toLowerCase() : value;
				const status = buf.indexOf(val) > -1;
				nestedMap.set(value, status);
				return status;
			}
		}
		return {
			tokenize,
			isTokenNested
		};
	}
	var NodeList = class {
		last() {
			const len = this.n.length;
			if (len > 0) return this.n[len - 1];
		}
		has() {
			return this.n.length > 0;
		}
		flush() {
			return this.n.length ? this.n.pop() : void 0;
		}
		push(value) {
			this.n.push(value);
		}
		ref() {
			return this.n;
		}
		constructor() {
			this.n = [];
		}
	};
	var createList = () => new NodeList();
	function parse(input, opts = {}) {
		const options = opts;
		const openTag = options.openTag || "[";
		const closeTag = options.closeTag || "]";
		const onlyAllowTags = (options.onlyAllowTags || []).filter(Boolean).map((tag) => tag.toLowerCase());
		const caseFreeTags = options.caseFreeTags || false;
		let tokenizer = null;
		const nodes = createList();
		const nestedNodes = createList();
		let activeTagNode = null;
		let activeTagNodesAttrName = null;
		const nestedTagsMap = new Set();
		function getValue(tokenValue) {
			return caseFreeTags ? tokenValue.toLowerCase() : tokenValue;
		}
		function isTokenNested(token) {
			const value = getValue(token.getValue());
			const { isTokenNested } = tokenizer || {};
			if (!nestedTagsMap.has(value) && typeof isTokenNested === "function") {
				if (isTokenNested(value)) {
					nestedTagsMap.add(value);
					return true;
				}
			}
			return nestedTagsMap.has(value);
		}
		function isTagNested(tagName) {
			return Boolean(nestedTagsMap.has(getValue(tagName)));
		}
		function isTagAllowed(value) {
			if (onlyAllowTags.length) return onlyAllowTags.indexOf(value.toLowerCase()) >= 0;
			return true;
		}
		function activeTagNodeFlush() {
			if (activeTagNode) {
				activeTagNode = null;
				activeTagNodesAttrName = null;
			}
		}
		function getNodesContent() {
			const lastNestedNode = nestedNodes.last();
			if (lastNestedNode && isTagNode(lastNestedNode)) return lastNestedNode.content;
			return nodes.ref();
		}
		function nodesAppendAsString(nodes, node, isNested = true) {
			if (Array.isArray(nodes) && typeof node !== "undefined") {
				nodes.push(node.toTagStart({
					openTag,
					closeTag
				}));
				if (Array.isArray(node.content) && node.content.length) {
					node.content.forEach((item) => {
						nodes.push(item);
					});
					if (isNested) nodes.push(node.toTagEnd({
						openTag,
						closeTag
					}));
				}
			}
		}
		function nodesAppend(node) {
			const nodes = getNodesContent();
			if (Array.isArray(nodes) && typeof node !== "undefined") {
				if (isTagNode(node)) {
					if (isTagAllowed(node.tag)) nodes.push(node.toTagNode());
					else nodesAppendAsString(nodes, node);
				} else nodes.push(node);
			}
		}
		function tagHandleStart(token) {
			activeTagNodeFlush();
			const tagNode = TagNode.create(token.getValue(), {}, [], {
				from: token.getStart(),
				to: token.getEnd()
			});
			const isNested = isTokenNested(token);
			activeTagNode = tagNode;
			if (isNested) nestedNodes.push(tagNode);
			else nodesAppend(tagNode);
		}
		function tagHandleEnd(token) {
			const tagName = token.getValue().slice(1);
			const lastNestedNode = nestedNodes.flush();
			activeTagNodeFlush();
			if (lastNestedNode) {
				if (isTagNode(lastNestedNode)) lastNestedNode.setEnd({
					from: token.getStart(),
					to: token.getEnd()
				});
				nodesAppend(lastNestedNode);
			} else if (!isTagNested(tagName)) nodesAppend(token.toString({
				openTag,
				closeTag
			}));
			else if (typeof options.onError === "function") {
				const tag = token.getValue();
				const line = token.getLine();
				const column = token.getColumn();
				options.onError({
					tagName: tag,
					lineNumber: line,
					columnNumber: column
				});
			}
		}
		function nodeHandle(token) {
			const tokenValue = token.getValue();
			const isNested = isTagNested(token.toString());
			if (activeTagNode) switch (token.type) {
				case 3:
					activeTagNodesAttrName = tokenValue;
					if (tokenValue) activeTagNode.attr(tokenValue, "");
					break;
				case 4:
					if (activeTagNodesAttrName) {
						activeTagNode.attr(activeTagNodesAttrName, tokenValue);
						activeTagNodesAttrName = null;
					} else activeTagNode.attr(tokenValue, tokenValue);
					break;
				case 5:
				case 6:
				case 1:
					if (isNested) activeTagNode.append(tokenValue);
					else nodesAppend(tokenValue);
					break;
				case 2: nodesAppend(token.toString({
					openTag,
					closeTag
				}));
			}
			else if (token.isText()) nodesAppend(tokenValue);
			else if (token.isTag()) nodesAppend(token.toString({
				openTag,
				closeTag
			}));
		}
		function onToken(token) {
			if (token.isTag()) {
				if (token.isStart()) tagHandleStart(token);
				if (token.isEnd()) tagHandleEnd(token);
			} else nodeHandle(token);
		}
		tokenizer = (opts.createTokenizer ? opts.createTokenizer : createLexer)(input, {
			onToken,
			openTag,
			closeTag,
			onlyAllowTags: options.onlyAllowTags,
			contextFreeTags: options.contextFreeTags,
			caseFreeTags: options.caseFreeTags,
			enableEscapeTags: options.enableEscapeTags,
			whitespaceInTags: options.whitespaceInTags
		});
		tokenizer.tokenize();
		do {
			const node = nestedNodes.flush();
			if (isTagNode(node) && isTagNested(node.tag)) nodesAppendAsString(getNodesContent(), node, false);
			else if (typeof node !== "undefined") nodesAppend(node);
		} while (nestedNodes.has());
		return nodes.ref();
	}
	var isObj = (value) => typeof value === "object" && value !== null;
	var isBool = (value) => typeof value === "boolean";
	function iterate(t, cb) {
		const tree = t;
		if (Array.isArray(tree)) for (let idx = 0; idx < tree.length; idx++) tree[idx] = iterate(cb(tree[idx]), cb);
		else if (isObj(tree) && "content" in tree) iterate(tree.content, cb);
		return tree;
	}
	function same(expected, actual) {
		if (typeof expected !== typeof actual) return false;
		if (!isObj(expected) || expected === null) return expected === actual;
		if (Array.isArray(expected)) return expected.every((exp) => [].some.call(actual, (act) => same(exp, act)));
		if (isObj(expected) && isObj(actual)) return Object.keys(expected).every((key) => {
			const ao = actual[key];
			const eo = expected[key];
			if (isObj(eo) && isObj(ao)) return same(eo, ao);
			if (isBool(eo)) return eo !== (ao === null);
			return ao === eo;
		});
		return false;
	}
	function match(t, expression, cb) {
		if (Array.isArray(expression)) return iterate(t, (node) => {
			for (let idx = 0; idx < expression.length; idx++) if (same(expression[idx], node)) return cb(node);
			return node;
		});
		return iterate(t, (node) => same(expression, node) ? cb(node) : node);
	}
	function createTree(tree, options) {
		const extendedTree = tree;
		extendedTree.messages = [...extendedTree.messages || []];
		extendedTree.options = {
			...options,
			...extendedTree.options
		};
		extendedTree.walk = function walkNodes(cb) {
			return iterate(this, cb);
		};
		extendedTree.match = function matchNodes(expr, cb) {
			return match(this, expr, cb);
		};
		return extendedTree;
	}
	function bbob(plugs) {
		const plugins = typeof plugs === "function" ? [plugs] : plugs || [];
		const mockRender = () => "";
		return { process(input, opts) {
			const options = opts || {
				skipParse: false,
				parser: parse,
				render: mockRender,
				data: null
			};
			const parseFn = options.parser || parse;
			const renderFn = options.render;
			const data = options.data || null;
			if (typeof parseFn !== "function") throw new Error("C1");
			const raw = options.skipParse && Array.isArray(input) ? input : parseFn(input, options);
			let tree = options.skipParse && Array.isArray(input) ? createTree(input || [], options) : createTree(raw, options);
			for (let idx = 0; idx < plugins.length; idx++) {
				const plugin = plugins[idx];
				if (typeof plugin === "function" && renderFn) tree = createTree(plugin(tree, {
					parse: parseFn,
					render: renderFn,
					iterate,
					data
				}) || tree, options);
			}
			return {
				get html() {
					if (typeof renderFn !== "function") throw new Error("C2");
					return renderFn(tree, tree.options);
				},
				tree,
				raw,
				messages: tree.messages
			};
		} };
	}
	var SELFCLOSE_END_TAG = "/>";
	var CLOSE_START_TAG = "</";
	var START_TAG = "<";
	var END_TAG = ">";
	var SAFE_ATTR_NAME = /^(?!on)[a-z_:][\w:.-]*$/i;
	var { hasOwnProperty } = Object.prototype;
	function renderAttrs(attrs) {
		let result = "";
		if (!attrs) return result;
		for (const key in attrs) if (hasOwnProperty.call(attrs, key) && SAFE_ATTR_NAME.test(key)) {
			const attr = attrValue(key, attrs[key]);
			if (attr) result += " " + attr;
		}
		return result;
	}
	function renderNode(node, options) {
		const { stripTags = false } = options || {};
		if (typeof node === "undefined" || node === null) return "";
		if (typeof node === "string" || typeof node === "number") return String(node);
		if (Array.isArray(node)) return render(node, options);
		if (isTagNode(node)) {
			if (stripTags) return render(node.content, options);
			const attrs = renderAttrs(node.attrs);
			if (node.content === null) return START_TAG + node.tag + attrs + SELFCLOSE_END_TAG;
			return START_TAG + node.tag + attrs + END_TAG + render(node.content, options) + CLOSE_START_TAG + node.tag + END_TAG;
		}
		return "";
	}
	function render(nodes, options) {
		if (nodes && Array.isArray(nodes)) return nodes.reduce((r, node) => r + renderNode(node, options), "");
		if (nodes) return renderNode(nodes, options);
		return "";
	}
	function html$1(source, plugins, options) {
		return bbob(plugins).process(source, {
			...options,
			render
		}).html;
	}
	function process(tags, tree, core, options) {
		return tree.walk((node) => {
			if (isTagNode(node)) {
				const tagCallback = tags[node.tag];
				if (typeof tagCallback === "function") return tagCallback(node, core, options);
			}
			return node;
		});
	}
	function createPreset(defTags, processor = process) {
		const presetFactory = (opts) => {
			presetFactory.options = Object.assign(presetFactory.options || {}, opts);
			function presetExecutor(tree, core) {
				return processor(defTags, tree, core, presetFactory.options || {});
			}
			presetExecutor.options = presetFactory.options;
			return presetExecutor;
		};
		presetFactory.extend = function presetExtend(callback) {
			return createPreset(callback(defTags, presetFactory.options), processor);
		};
		return presetFactory;
	}
	var isStartsWith = (node, type) => node[0] === type;
	var styleAttrs = (attrs) => {
		const values = attrs || {};
		return Object.keys(values).reduce((acc, key) => {
			const value = values[key];
			if (typeof value === "string") {
				if (key === "color") return acc.concat(`color:${value};`);
				if (key === "size") return acc.concat(`font-size:${value};`);
			}
			return acc;
		}, []).join(" ");
	};
	var toListNodes = (content) => {
		if (content && Array.isArray(content)) return content.reduce((acc, node) => {
			const listItem = acc[acc.length - 1];
			if (isStringNode(node) && isStartsWith(String(node), "*")) {
				const content = String(node).slice(1);
				acc.push(TagNode.create("li", {}, [content]));
				return acc;
			}
			if (isTagNode(node) && TagNode.isOf(node, "*")) {
				acc.push(TagNode.create("li", {}, []));
				return acc;
			}
			if (!isTagNode(listItem)) {
				acc.push(node);
				return acc;
			}
			if (listItem && isTagNode(listItem) && Array.isArray(listItem.content)) {
				listItem.content = listItem.content.concat(node);
				return acc;
			}
			acc.push(node);
			return acc;
		}, []);
		return content;
	};
	var renderUrl = (node, render) => getUniqAttr(node.attrs) ? getUniqAttr(node.attrs) : render(node.content || []);
	var toNode = (tag, attrs, content) => TagNode.create(tag, attrs, content);
	var IMG_ALLOWED_ATTRS = [
		"width",
		"height",
		"alt",
		"title",
		"class",
		"id",
		"style"
	];
	var isAllowedImgAttr = (name) => IMG_ALLOWED_ATTRS.includes(name) || /^data-[a-z0-9_-]+$/i.test(name);
	var toStyle = (style) => ({ style });
	var toEm = (value) => `${Number(value) / 10}em`;
	var defineStyleNode = (tag, style) => (node) => toNode(tag, toStyle(style), node.content);
	var es_default = createPreset(function createTags() {
		return {
			b: defineStyleNode("span", "font-weight: bold;"),
			i: defineStyleNode("span", "font-style: italic;"),
			u: defineStyleNode("span", "text-decoration: underline;"),
			s: defineStyleNode("span", "text-decoration: line-through;"),
			url: (node, { render }) => toNode("a", { href: renderUrl(node, render) }, node.content),
			img: (node, { render }) => {
				const source = node.attrs || {};
				const attrs = {};
				Object.keys(source).filter(isAllowedImgAttr).forEach((name) => {
					attrs[name] = source[name];
				});
				attrs.src = render(node.content);
				return toNode("img", attrs, null);
			},
			quote: (node) => toNode("blockquote", {}, [toNode("p", {}, node.content)]),
			code: (node) => toNode("pre", {}, node.content),
			style: (node) => toNode("span", toStyle(styleAttrs(node.attrs)), node.content),
			list: (node) => {
				const type = getUniqAttr(node.attrs);
				return toNode(type ? "ol" : "ul", type ? { type } : {}, toListNodes(node.content));
			},
			color: (node) => toNode("span", toStyle(`color: ${getUniqAttr(node.attrs)};`), node.content),
			size: (node) => toNode("span", toStyle(`font-size: ${toEm(getUniqAttr(node.attrs))};`), node.content)
		};
	}());
	function createTurndownService$1(config) {
		const service = new TurndownService({
			headingStyle: "atx",
			codeBlockStyle: "fenced",
			emDelimiter: "*",
			strongDelimiter: "**",
			linkStyle: "inlined",
			...config
		});
		service.addRule("strikethrough", {
			filter: [
				"del",
				"s",
				"strike"
			],
			replacement: (content) => `~~${content}~~`
		});
		const bold = /font-weight\s*:\s*(?:bold|[6-9]00)/i;
		const italic = /font-style\s*:\s*italic/i;
		const strike = /text-decoration\s*:\s*line-through/i;
		service.addRule("bbcodeEmphasis", {
			filter: (node) => node.nodeName === "SPAN" && [
				bold,
				italic,
				strike
			].some((style) => style.test(node.getAttribute("style") ?? "")),
			replacement: (content, node) => {
				const style = node.getAttribute("style") ?? "";
				const open = `${strike.test(style) ? "~~" : ""}${bold.test(style) ? "**" : ""}${italic.test(style) ? "*" : ""}`;
				return content.trim() ? `${open}${content}${[...open].reverse().join("")}` : content;
			}
		});
		service.remove(config?.removeElements ?? [
			"script",
			"style",
			"nav",
			"header",
			"footer",
			"aside",
			"iframe"
		]);
		return service;
	}
	var BLOCK_TAG = /\n*(<\/?(?:blockquote|p|pre|ul|ol|li|table|thead|tbody|tr|td|th|h[1-6])\b[^>]*>)\n*/g;
	function expandForumTags(body, attachments) {
		return body.replace(/\[attach\]\s*(\d+)\s*\[\/attach\]/gi, (_, id) => {
			const file = attachments?.get(id);
			if (!file) return `[i]attachment ${id}[/i]`;
			return file.image ? `[img]${file.url}[/img]` : `[url=${file.url}]${file.name?.replace(/[[\]]/g, "") || `attachment ${id}`}[/url]`;
		}).replace(/\[email\]([^\[\]\s]+)\[\/email\]/gi, "[url=mailto:$1]$1[/url]").replace(/\[email=([^\]\s]+)\]([\s\S]*?)\[\/email\]/gi, "[url=mailto:$1]$2[/url]");
	}
	var OPEN = "";
	var CLOSE = "";
	var hideBrackets = (text) => text.replace(/\[/g, OPEN).replace(/\]/g, CLOSE);
	function keepLiteralBrackets(body, tags) {
		const known = new Set(tags.map((tag) => tag.toLowerCase()));
		const single = new Set([
			"*",
			"hr",
			"br"
		]);
		const text = body.replace(/(\[code(?:=[^\]]*)?\])([\s\S]*?)(\[\/code\])/gi, (_, open, code, close) => open + hideBrackets(code) + close);
		const names = [...text.matchAll(/\[(\/?)([^\[\]\s=]+)[^\[\]]*\]/g)];
		const opened = new Set(names.filter((match) => !match[1]).map((match) => match[2].toLowerCase()));
		const closed = new Set(names.filter((match) => match[1]).map((match) => match[2].toLowerCase()));
		return text.replace(/\[(\/?)([^\[\]\s=]*)[^\[\]]*\]/g, (whole, _slash, tag) => {
			const name = tag.toLowerCase();
			return known.has(name) && (single.has(name) || opened.has(name) && closed.has(name)) ? whole : hideBrackets(whole);
		});
	}
	function bbcodeToHtml(body, attachments, tags) {
		const expanded = expandForumTags(body.replace(/\r\n?/g, "\n"), attachments);
		return html$1(tags ? keepLiteralBrackets(expanded, tags) : expanded, es_default()).replaceAll(OPEN, "[").replaceAll(CLOSE, "]").split(/(<pre>[\s\S]*?<\/pre>)/).map((part) => part.startsWith("<pre>") ? part.replace(/^<pre>([\s\S]*)<\/pre>$/, "<pre><code>$1</code></pre>") : part.replace(BLOCK_TAG, "$1").replace(/\n/g, "<br>")).join("");
	}
	function bodyToMarkdown(body, format, attachments, bbcodeTags) {
		if (format === "markdown") return body;
		const html = format === "bbcode" ? bbcodeToHtml(body, attachments, bbcodeTags) : body;
		return createTurndownService$1().turndown(html);
	}
	function renderTemplate(template, values) {
		return template.replace(/\{(\w+)\}/g, (match, key) => Object.prototype.hasOwnProperty.call(values, key) ? String(values[key] ?? "") : match);
	}
	function renderFrontmatter(template, values) {
		return template.split("\n").map((line) => {
			if (!/\{\w+\}/.test(line)) return line;
			const key = /^\s*(?:[^\s:#][^:#]*:|-(?=\s))\s*/.exec(line)?.[0];
			if (!key) return renderTemplate(line, values);
			let scalar = line.slice(key.length);
			if (scalar.startsWith("\"") && scalar.endsWith("\"") || scalar.startsWith("'") && scalar.endsWith("'")) scalar = scalar.slice(1, -1);
			const exact = scalar.match(/^\{(\w+)\}$/);
			const value = exact && Object.prototype.hasOwnProperty.call(values, exact[1]) ? values[exact[1]] : renderTemplate(scalar, values);
			return key + JSON.stringify(value ?? "");
		}).join("\n");
	}
	var RAW_TEXT = new Set(["script", "style"]);
	var ENTITIES = {
		nbsp: " ",
		lt: "<",
		gt: ">",
		quot: "\"",
		apos: "'",
		amp: "&",
		hellip: "…"
	};
	function decodeEntities(text) {
		return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => {
			if (name) return ENTITIES[name.toLowerCase()] ?? whole;
			const code = hex ? parseInt(hex, 16) : Number(decimal);
			return code > 0 && code <= 1114111 ? String.fromCodePoint(code) : whole;
		});
	}
	function escapeHtml(text) {
		return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
	}
	function scanHtml(source) {
		const tags = [];
		const open = new Map();
		const opening = /<(!--|[!?]|\/?[a-z][^\s/>]*)/gi;
		for (let match = opening.exec(source); match; match = opening.exec(source)) {
			const comment = match[1] === "!--";
			const until = comment ? source.indexOf("-->", opening.lastIndex) : source.indexOf(">", opening.lastIndex);
			if (until < 0) break;
			const end = until + (comment ? 3 : 1);
			const closing = match[1].startsWith("/");
			const name = match[1].slice(closing ? 1 : 0).toLowerCase();
			const tag = {
				name,
				text: source.slice(match.index, end),
				start: match.index,
				end,
				index: tags.length,
				closing
			};
			tags.push(tag);
			opening.lastIndex = end;
			const unclosed = open.get(name);
			if (closing) {
				const opener = unclosed?.pop();
				if (opener) opener.close = tag;
			} else if (unclosed) unclosed.push(tag);
			else open.set(name, [tag]);
			if (!closing && RAW_TEXT.has(name)) {
				const last = new RegExp(`</${name}\\b`, "gi");
				last.lastIndex = end;
				const found = last.exec(source);
				if (!found) break;
				opening.lastIndex = found.index;
			}
		}
		const next = new Map();
		for (const tag of [...tags].reverse()) if (tag.closing) next.set(tag.name, tag);
		else if (!tag.close) tag.stop = next.get(tag.name);
		return {
			source,
			tags
		};
	}
	function attributes(tag) {
		const found = {};
		const inside = tag.text.slice(tag.name.length + 1, -1);
		for (const [, name, double, single, bare] of inside.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g)) {
			const key = name.toLowerCase();
			if (!Object.prototype.hasOwnProperty.call(found, key)) found[key] = decodeEntities(double ?? single ?? bare ?? "");
		}
		return found;
	}
	function hasClass(values, name) {
		return (values.class ?? "").split(/\s+/).includes(name);
	}
	function openTag(name, values) {
		return `<${name}${Object.entries(values).map(([key, value]) => ` ${key}="${escapeHtml(value)}"`).join("")}>`;
	}
	var within = (tag) => ({
		after: tag,
		before: tag.close
	});
	function* findTags(html, name, where = () => true, range = {}) {
		const to = range.before?.index ?? html.tags.length;
		for (let index = (range.after?.index ?? -1) + 1; index < to; index++) {
			const tag = html.tags[index];
			if (!tag.closing && (name ? tag.name === name : tag.name !== "!--") && where(attributes(tag))) yield tag;
		}
	}
	function findTag(html, name, where, range) {
		for (const tag of findTags(html, name, where, range)) return tag;
	}
	function innerHtml(html, tag) {
		const close = tag?.close ?? tag?.stop;
		return tag && close && html.source.slice(tag.end, close.start);
	}
	function textContent(fragment) {
		const { source, tags } = scanHtml(fragment);
		let text = "";
		let at = 0;
		for (const tag of tags) {
			if (tag.start < at) continue;
			text += source.slice(at, tag.start);
			at = RAW_TEXT.has(tag.name) && !tag.closing ? tag.close?.end ?? source.length : tag.end;
		}
		return decodeEntities(text + source.slice(at));
	}
	var plainText = (fragment) => textContent(fragment).replace(/\s+/g, " ").trim();
	function rewriteHtml(fragment, change) {
		const html = scanHtml(fragment);
		let out = "";
		let at = 0;
		for (const tag of html.tags) {
			if (tag.closing || tag.start < at) continue;
			const made = change(tag, html);
			if (!made) continue;
			const end = "tag" in made || tag.name === "!--" ? tag.end : tag.close?.end;
			if (end === void 0) continue;
			out += fragment.slice(at, tag.start) + ("tag" in made ? made.tag : made.element);
			at = end;
		}
		return out + fragment.slice(at);
	}
	function metaCharset(head) {
		for (const tag of findTags(scanHtml(head), "meta")) {
			const values = attributes(tag);
			const charset = values.charset || /charset=([\w-]+)/i.exec(values.content ?? "")?.[1];
			if (charset) return charset;
		}
	}
	async function responseText(response) {
		const bytes = new Uint8Array(await response.arrayBuffer());
		let charset = (/charset=["']?([\w-]+)/i.exec(response.headers.get("content-type") ?? "")?.[1] ?? metaCharset(new TextDecoder("latin1").decode(bytes.subarray(0, 2048))) ?? "utf-8").toLowerCase();
		if (charset === "gb2312" || charset === "gbk") charset = "gb18030";
		try {
			return new TextDecoder(charset).decode(bytes);
		} catch {
			return new TextDecoder("utf-8").decode(bytes);
		}
	}
	function readPath(value, path) {
		for (const key of path.split(".")) {
			if (!key || [
				"__proto__",
				"prototype",
				"constructor"
			].includes(key) || !isRecord(value) || !Object.prototype.hasOwnProperty.call(value, key)) return void 0;
			value = value[key];
		}
		return value;
	}
	function readAll(value, path) {
		const [key, ...rest] = path.split(".");
		const next = readPath(value, key);
		if (!rest.length) return next;
		const tail = rest.join(".");
		return Array.isArray(next) ? next.map((entry) => readAll(entry, tail)).filter((entry) => entry !== void 0) : readAll(next, tail);
	}
	function isBlank(value) {
		if (value === void 0 || value === null || value === "" || value === 0 || value === false) return true;
		return Array.isArray(value) ? value.every(isBlank) : isRecord(value) && Object.keys(value).length === 0;
	}
	function isRecord(value) {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}
	function blockTemplate(config, key) {
		const block = config[key];
		return isRecord(block) && typeof block.template === "string" ? block.template : void 0;
	}
	function record(value, path) {
		if (!isRecord(value)) throw new ConversionError("INVALID_RESPONSE", `Expected object at ${path}`);
		return value;
	}
	function field(data, key, mapping) {
		const path = mapping[key];
		if (typeof path !== "string") throw new ConversionError("CONFIG_INVALID", `Missing field mapping: ${key}`);
		return readPath(data, path);
	}
	function textField(value, path, allowEmpty = false) {
		if (typeof value !== "string" || !allowEmpty && !value.trim()) throw new ConversionError("INVALID_RESPONSE", `Expected ${allowEmpty ? "" : "nonempty "}string at ${path}`);
		return value;
	}
	function numberField(value, path) {
		if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new ConversionError("INVALID_RESPONSE", `Expected nonnegative number at ${path}`);
		return value;
	}
	function dateField(value, path) {
		const date = new Date(numberField(value, path) * 1e3);
		if (!Number.isFinite(date.getTime())) throw new ConversionError("INVALID_RESPONSE", `Invalid timestamp at ${path}`);
		return date.toISOString();
	}
	function siteMessage(body, responseConfig) {
		const message = typeof responseConfig.message_field === "string" ? readPath(body, responseConfig.message_field) : void 0;
		return typeof message === "string" && message.trim() ? message.trim() : void 0;
	}
	function parseJson$1(text, responseConfig, stage) {
		let parsed;
		try {
			parsed = JSON.parse(text);
		} catch {
			throw new ConversionError("INVALID_RESPONSE", `Malformed JSON during ${stage}`, { stage });
		}
		const result = record(parsed, stage);
		if (typeof responseConfig.success_field === "string" && readPath(result, responseConfig.success_field) !== responseConfig.success_value) {
			const message = siteMessage(result, responseConfig);
			throw new ConversionError("API_REJECTED", message ? `The site answered during ${stage}: ${message}` : `API success check failed during ${stage}`, { stage });
		}
		return result;
	}
	function requestOptions(config, context) {
		const api = record(config.api, "api");
		const request = isRecord(api.request) ? api.request : {};
		const runtime = isRecord(config.runtime) ? config.runtime : {};
		const http = isRecord(config.http) ? config.http : {};
		return {
			credentials: typeof request.credentials === "boolean" ? request.credentials : void 0,
			headers: typeof request.accept === "string" ? { Accept: request.accept } : {},
			timeoutMs: typeof runtime.timeout_ms === "number" ? runtime.timeout_ms : 3e4,
			signal: context.signal,
			challengeMarkers: Array.isArray(http.challenge_markers) ? http.challenge_markers.filter((marker) => typeof marker === "string") : void 0
		};
	}
	function isChallenge(response, markers) {
		return !!markers?.length && /^\s*</.test(response.text) && markers.some((marker) => response.text.includes(marker));
	}
	var fetchHttpFetcher = { async get(url, options) {
		const response = await fetch(url, {
			credentials: options?.credentials ? "include" : "same-origin",
			headers: options?.headers,
			signal: options?.signal
		});
		return {
			ok: response.ok,
			status: response.status,
			text: await responseText(response)
		};
	} };
	async function request(fetcher, url, options, details) {
		assertNotAborted(options.signal);
		await fetcher.pause?.(options.signal);
		const controller = new AbortController();
		let timeout;
		let rejectAbort = () => {};
		const aborted = new Promise((_resolve, reject) => {
			rejectAbort = reject;
		});
		const cancel = () => {
			rejectAbort(new ConversionError("ABORTED", "Export cancelled", details));
			controller.abort();
		};
		options.signal?.addEventListener("abort", cancel, { once: true });
		timeout = setTimeout(() => {
			rejectAbort(new ConversionError("TIMEOUT", `Request timed out during ${details.stage}`, details));
			controller.abort();
		}, options.timeoutMs ?? 3e4);
		try {
			const response = await Promise.race([fetcher.get(url, {
				...options,
				signal: controller.signal
			}), aborted]);
			assertNotAborted(options.signal);
			const refusal = {
				...details,
				status: response.status
			};
			if (response.status === 429) throw new ConversionError("RATE_LIMITED", `HTTP 429 during ${details.stage}: the site asks for fewer requests`, refusal);
			if (isChallenge(response, options.challengeMarkers)) throw new ConversionError("CHALLENGE", `The site asks for a human check (${details.stage}); open it in the browser first`, refusal);
			return response;
		} catch (error) {
			if (error instanceof ConversionError) throw error;
			assertNotAborted(options.signal);
			throw new ConversionError("NETWORK_ERROR", `Request failed during ${details.stage}`, details);
		} finally {
			clearTimeout(timeout);
			options.signal?.removeEventListener("abort", cancel);
		}
	}
	var REFUSALS = {
		401: "the site wants a login for this",
		403: "the site refuses access, a login or more rights may be needed",
		404: "not found, or only shown after a login"
	};
	function requireOk(response, stage, responseConfig = {}) {
		if (response.ok) return;
		let message;
		try {
			message = siteMessage(JSON.parse(response.text), responseConfig);
		} catch {}
		const reason = message ?? REFUSALS[response.status];
		throw new ConversionError(response.status === 401 || response.status === 403 ? "ACCESS_DENIED" : "HTTP_ERROR", `HTTP ${response.status} during ${stage}${reason ? `: ${reason}` : ""}`, {
			stage,
			status: response.status
		});
	}
	function pacedFetcher(fetcher, api) {
		let first = true;
		return {
			get: (url, options) => fetcher.get(url, options),
			async pause(signal) {
				if (!first) await pageDelay(api, signal);
				first = false;
			}
		};
	}
	async function pageDelay(api, signal) {
		assertNotAborted(signal);
		const config = isRecord(api.page_delay) ? api.page_delay : {};
		const min = typeof config.min_ms === "number" ? config.min_ms : 0;
		const max = typeof config.max_ms === "number" ? config.max_ms : min;
		const jitter = typeof config.jitter === "number" ? config.jitter : 0;
		const duration = Math.max(0, Math.round((min + Math.random() * (max - min)) * (1 + (Math.random() * 2 - 1) * jitter)));
		if (!duration) return;
		await new Promise((resolve, reject) => {
			const finish = () => {
				signal?.removeEventListener("abort", cancel);
				resolve();
			};
			const timer = setTimeout(finish, duration);
			const cancel = () => {
				clearTimeout(timer);
				signal?.removeEventListener("abort", cancel);
				reject(new ConversionError("ABORTED", "Export cancelled"));
			};
			signal?.addEventListener("abort", cancel, { once: true });
		});
	}
	var DEFAULT_COMMENT$2 = "<!-- post:{id} -->\n**u/{author}** · {score} points · *{date}*\n\n{content}\n";
	var DEFAULT_HEADER$2 = "\n\n{delimiter}\n\n## Comments ({count})\n";
	var MORE_BATCH = 100;
	var isMore = (node) => "more" in node;
	function vars(config, threadId, extra = {}) {
		return {
			base_url: String(record(config.site, "site").base_url),
			thread_id: threadId,
			topic_id: threadId,
			...extra
		};
	}
	function parseJson(text, stage) {
		try {
			return JSON.parse(text);
		} catch {
			throw new ConversionError("INVALID_RESPONSE", `Malformed JSON during ${stage}`, { stage });
		}
	}
	function listing(value) {
		if (!isRecord(value) || !isRecord(value.data) || !Array.isArray(value.data.children)) return [];
		return value.data.children.filter(isRecord);
	}
	function buildTree(things, index, parent) {
		const nodes = [];
		for (const thing of things) {
			const data = isRecord(thing.data) ? thing.data : void 0;
			if (!data) continue;
			if (thing.kind === "t1" && typeof data.id === "string") {
				const comment = {
					id: data.id,
					data,
					replies: []
				};
				index.set(`t1_${data.id}`, comment);
				comment.replies = buildTree(listing(data.replies), index, `t1_${data.id}`);
				nodes.push(comment);
			} else if (thing.kind === "more") {
				const ids = Array.isArray(data.children) ? data.children.filter((id) => typeof id === "string") : [];
				const count = typeof data.count === "number" ? data.count : ids.length;
				nodes.push({
					more: true,
					parent: typeof data.parent_id === "string" ? data.parent_id : parent,
					ids,
					count
				});
			}
		}
		return nodes;
	}
	var count = (nodes) => nodes.reduce((total, node) => total + (isMore(node) ? 0 : 1 + count(node.replies)), 0);
	function stubs(nodes) {
		const found = [];
		const queue = [nodes];
		while (queue.length) {
			const list = queue.shift();
			for (const node of list) if (isMore(node)) {
				if (!node.reason) found.push({
					list,
					stub: node
				});
			} else queue.push(node.replies);
		}
		return found;
	}
	function splice(list, stub, things, index) {
		const placed = [];
		for (const thing of things) {
			const parentId = isRecord(thing.data) && typeof thing.data.parent_id === "string" ? thing.data.parent_id : stub.parent;
			const [node] = buildTree([thing], index, parentId);
			if (!node) continue;
			const parent = parentId === stub.parent ? void 0 : index.get(parentId);
			if (parent) parent.replies.push(node);
			else placed.push(node);
		}
		list.splice(list.indexOf(stub), 1, ...placed);
	}
	function postBody(post) {
		const media = isRecord(post.media_metadata) ? post.media_metadata : {};
		const mediaUrl = (id) => {
			const item = media[id];
			if (!isRecord(item) || !isRecord(item.s)) return void 0;
			const url = item.s.u ?? item.s.gif ?? item.s.mp4;
			return typeof url === "string" ? url : void 0;
		};
		const parts = [];
		if (typeof post.selftext === "string" && post.selftext.trim()) parts.push(post.selftext.replace(/!\[([^\]]*)\]\(([A-Za-z0-9_|-]+)\)/g, (whole, alt, id) => {
			const url = mediaUrl(id);
			return url ? `![${alt}](${url})` : whole;
		}).trim());
		const gallery = isRecord(post.gallery_data) && Array.isArray(post.gallery_data.items) ? post.gallery_data.items.filter(isRecord) : [];
		for (const item of gallery) {
			const url = typeof item.media_id === "string" ? mediaUrl(item.media_id) : void 0;
			if (url) parts.push(`![${typeof item.caption === "string" ? item.caption.replace(/[[\]]/g, "") : ""}](${url})`);
		}
		const video = isRecord(post.media) && isRecord(post.media.reddit_video) ? post.media.reddit_video.fallback_url : void 0;
		if (typeof video === "string") parts.push(`[Video](${video})`);
		if (isRecord(post.poll_data) && Array.isArray(post.poll_data.options)) parts.push([
			"**Poll:**",
			"",
			...post.poll_data.options.filter(isRecord).map((option) => `- ${String(option.text ?? "")}${typeof option.vote_count === "number" ? ` (${option.vote_count})` : ""}`)
		].join("\n"));
		const url = typeof post.url_overridden_by_dest === "string" ? post.url_overridden_by_dest : typeof post.url === "string" ? post.url : void 0;
		if (!post.is_self && url && !gallery.length && typeof video !== "string") parts.push(post.post_hint === "image" || /\.(?:png|jpe?g|gif|webp)(?:\?|$)/i.test(url) ? `![](${url})` : `[${url}](${url})`);
		const crosspost = Array.isArray(post.crosspost_parent_list) ? post.crosspost_parent_list.find(isRecord) : void 0;
		if (crosspost) {
			const from = typeof crosspost.subreddit_name_prefixed === "string" ? crosspost.subreddit_name_prefixed : "another subreddit";
			const link = typeof crosspost.permalink === "string" ? `https://www.reddit.com${crosspost.permalink}` : "";
			const body = postBody({
				...crosspost,
				crosspost_parent_list: void 0
			});
			parts.push(`> Crossposted from ${link ? `[${from}](${link})` : from}${body ? `\n>\n${body.split("\n").map((line) => line ? `> ${line}` : ">").join("\n")}` : ""}`);
		}
		return parts.join("\n\n");
	}
	function profileTags(config) {
		return isRecord(config.metadata) && Array.isArray(config.metadata.tags) ? config.metadata.tags.filter((tag) => typeof tag === "string") : [];
	}
	function requirePost(response, stage) {
		if (response.ok) return;
		let reason;
		try {
			reason = JSON.parse(response.text).reason;
		} catch {}
		const why = {
			private: "The community is private",
			quarantined: "The community is quarantined: open it on Reddit and opt in first",
			banned: "The community is banned",
			gold_only: "The community is for Reddit Premium members only"
		};
		if (typeof reason === "string" && why[reason]) throw new ConversionError("ACCESS_DENIED", why[reason], {
			stage,
			status: response.status
		});
		requireOk(response, stage);
	}
	function postOf(value, stage) {
		const post = listing((Array.isArray(value) ? value : [value])[0]).find((thing) => thing.kind === "t3");
		if (!post || !isRecord(post.data)) throw new ConversionError("API_REJECTED", "Post not found, removed, or in a private or quarantined community", { stage });
		return post.data;
	}
	async function fetchRedditThreadState(threadId, fetcher, config, context = {}) {
		const response = await request(fetcher, interpolate(textField(record(config.api, "api").json_endpoint, "api.json_endpoint"), vars(config, threadId)), requestOptions(config, context), { stage: "post" });
		requirePost(response, "post");
		const post = postOf(parseJson(response.text, "post"), "post");
		return { replies: typeof post.num_comments === "number" ? post.num_comments : void 0 };
	}
	async function fetchRedditContent(threadId, fetcher, config, context = {}) {
		const api = record(config.api, "api");
		const options = requestOptions(config, context);
		const delimiter = typeof config.delimiter === "string" ? config.delimiter : "---";
		const template = (key, fallback) => isRecord(config[key]) && typeof config[key].template === "string" ? config[key].template : fallback;
		const budget = typeof api.max_pages === "number" ? api.max_pages : 20;
		context.onProgress?.("Fetching post");
		const response = await request(fetcher, interpolate(textField(api.thread_endpoint, "api.thread_endpoint"), vars(config, threadId)), options, { stage: "post" });
		requirePost(response, "post");
		const parsed = parseJson(response.text, "post");
		if (!Array.isArray(parsed) || parsed.length < 2) throw new ConversionError("INVALID_RESPONSE", "Expected the post and its comments", { stage: "post" });
		const post = postOf(parsed, "post");
		const title = textField(post.title, "post.title");
		const index = new Map();
		const tree = buildTree(listing(parsed[1]), index, `t3_${threadId}`);
		let requests = 0;
		for (let pending = stubs(tree); pending.length; pending = stubs(tree)) {
			const { list, stub } = pending[0];
			if (requests >= budget) {
				for (const entry of pending) entry.stub.reason = `over this export's limit of ${budget} extra requests`;
				break;
			}
			assertNotAborted(context.signal);
			await pageDelay(api, context.signal);
			requests++;
			try {
				if (stub.ids.length && typeof api.posts_endpoint === "string") {
					const ids = stub.ids.slice(0, MORE_BATCH);
					context.onProgress?.(`Fetching more comments (${requests})`);
					const more = await request(fetcher, interpolate(api.posts_endpoint, vars(config, threadId, { children: ids.join(",") })), options, {
						stage: "comments",
						page: requests
					});
					requireOk(more, "comments");
					const body = parseJson(more.text, "comments");
					const things = isRecord(body) && isRecord(body.json) && isRecord(body.json.data) && Array.isArray(body.json.data.things) ? body.json.data.things.filter(isRecord) : void 0;
					if (!things) throw new ConversionError("INVALID_RESPONSE", "Unexpected \"more comments\" response", { stage: "comments" });
					const rest = stub.ids.length > MORE_BATCH ? {
						...stub,
						ids: stub.ids.slice(MORE_BATCH),
						count: Math.max(0, stub.count - ids.length)
					} : void 0;
					splice(list, stub, things, index);
					if (rest) list.push(rest);
				} else if (!stub.ids.length && stub.parent.startsWith("t1_") && typeof api.nested_endpoint === "string") {
					context.onProgress?.(`Fetching a deeper thread (${requests})`);
					const deeper = await request(fetcher, interpolate(api.nested_endpoint, vars(config, threadId, { post_id: stub.parent.slice(3) })), options, {
						stage: "thread",
						page: requests
					});
					requireOk(deeper, "thread");
					const page = parseJson(deeper.text, "thread");
					const root = Array.isArray(page) ? listing(page[1]).find((thing) => thing.kind === "t1") : void 0;
					const replies = root && isRecord(root.data) ? listing(root.data.replies) : [];
					list.splice(list.indexOf(stub), 1, ...buildTree(replies, index, stub.parent));
				} else stub.reason = "not offered by Reddit";
			} catch (error) {
				if (error instanceof ConversionError && error.code === "ABORTED") throw error;
				stub.reason = error instanceof Error ? error.message : String(error);
				if (stopsBatch(error)) {
					for (const entry of stubs(tree)) entry.stub.reason = stub.reason;
					break;
				}
			}
		}
		assertNotAborted(context.signal);
		const commentTemplate = template("comment", DEFAULT_COMMENT$2);
		const quote = (text, depth) => depth ? text.split("\n").map((line) => `${"> ".repeat(depth)}${line}`.trimEnd()).join("\n") : text;
		const render = (nodes, depth) => nodes.flatMap((node) => {
			if (isMore(node)) {
				const n = Math.max(node.count, node.ids.length, 1);
				return [quote(`*${n} more ${n === 1 ? "reply" : "replies"} not included (${node.reason ?? "not loaded"}).*`, depth)];
			}
			const data = node.data;
			const entry = renderTemplate(commentTemplate, {
				id: typeof data.id === "string" ? data.id : "",
				author: typeof data.author === "string" ? data.author : "[deleted]",
				score: typeof data.score === "number" ? data.score : "",
				date: typeof data.created_utc === "number" ? dateField(data.created_utc, "comment.created_utc") : "",
				content: typeof data.body === "string" ? data.body.trim() : "",
				delimiter
			}).trim();
			return [quote(entry, depth), ...render(node.replies, depth + 1)];
		});
		const exported = count(tree);
		const parts = [postBody(post)];
		if (tree.length) parts.push(renderTemplate(template("comments_header", DEFAULT_HEADER$2), {
			count: exported,
			delimiter
		}).trim(), ...render(tree, 0));
		const markdown = parts.map((part) => part.trim()).filter(Boolean).join("\n\n");
		const subreddit = typeof post.subreddit === "string" ? post.subreddit : void 0;
		const flair = typeof post.link_flair_text === "string" && post.link_flair_text.trim() ? post.link_flair_text.trim() : void 0;
		const metadata = {
			title,
			tags: [...new Set([
				...profileTags(config),
				...subreddit ? [`r/${subreddit}`] : [],
				...flair ? [flair] : []
			])]
		};
		if (typeof post.author === "string") metadata.author = post.author;
		if (typeof post.created_utc === "number") metadata.date = dateField(post.created_utc, "post.created_utc");
		if (typeof post.score === "number") metadata.score = post.score;
		if (typeof post.num_comments === "number") metadata.replies = post.num_comments;
		if (post.over_18 === true) metadata.nsfw = true;
		context.onMetadata?.(metadata);
		return `${markdown}\n`;
	}
	init_config();
	var DEFAULT_COMMENT$1 = "**#{index} {author}** · *{date}*\n\n{content}\n";
	var DEFAULT_HEADER$1 = "{delimiter}\n\n## Replies ({count})\n";
	function parseForumDate(text, utcOffset = "+08:00") {
		const match = /(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
		if (!match) return text.trim();
		const [, y, mo, d, h = "0", mi = "0", s = "0"] = match;
		const pad = (value) => value.padStart(2, "0");
		const time = Date.parse(`${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(s)}${utcOffset}`);
		return Number.isFinite(time) ? new Date(time).toISOString() : text.trim();
	}
	var HIDDEN = /^display:\s*none;?$/i;
	var isNoise = (name, values) => name === "!--" || name === "script" || name === "style" || name === "font" && values.class === "jammer" || (name === "span" || name === "div") && HIDDEN.test((values.style ?? "").trim()) || name === "div" && hasClass(values, "tip_4");
	function codeBlock(html, block) {
		const list = findTag(html, "ol", void 0, within(block));
		if (!list) return void 0;
		const items = [...findTags(html, "li", void 0, within(list))];
		const end = list.close?.start ?? block.close?.start;
		return `<pre><code>${escapeHtml(items.map((item, index) => textContent(html.source.slice(item.end, items[index + 1]?.start ?? end)).trimEnd()).join("\n"))}</code></pre>`;
	}
	function cleanBody(body, pageUrl) {
		const absolute = (url) => {
			if (/^(?:[a-z]+:|#)/i.test(url)) return url;
			try {
				return new URL(url, pageUrl).href;
			} catch {
				return url;
			}
		};
		return rewriteHtml(body, (tag, html) => {
			if (tag.name === "ignore_js_op") return { tag: "" };
			const values = attributes(tag);
			if (isNoise(tag.name, values)) return { element: "" };
			if (tag.name === "div" && hasClass(values, "blockcode")) {
				const code = codeBlock(html, tag);
				return code === void 0 ? void 0 : { element: code };
			}
			const changed = { ...values };
			if (tag.name === "img") {
				if (values.smilieid) return { tag: "" };
				const real = values.zoomfile || values.file;
				if (real) changed.src = real;
			}
			for (const name of ["href", "src"]) if (changed[name]) changed[name] = absolute(changed[name]);
			return changed.href === values.href && changed.src === values.src ? void 0 : { tag: openTag(tag.name, changed) };
		});
	}
	var byId = (id) => (values) => values.id === id;
	var POST_ID = /^post_(\d+)$/;
	function parseDiscuzPage(source, pageUrl, utcOffset) {
		const html = scanHtml(source);
		const inner = (tag) => innerHtml(html, tag);
		const notice = findTag(html, "div", byId("messagetext"));
		if (notice && !findTag(html, void 0, byId("postlist"))) throw new ConversionError("ACCESS_DENIED", plainText(inner(findTag(html, "p", void 0, within(notice))) ?? inner(notice) ?? "") || "The forum refused the page", { stage: "thread" });
		const starts = [...findTags(html, "div", (values) => POST_ID.test(values.id ?? ""))];
		const listEnd = starts.length ? findTag(html, void 0, byId("postlistreply"), { after: starts[starts.length - 1] }) : void 0;
		const posts = starts.map((start, index) => {
			const pid = POST_ID.exec(attributes(start).id)[1];
			const range = {
				after: start,
				before: starts[index + 1] ?? listEnd
			};
			const find = (name, where, after = start) => findTag(html, name, where, {
				...range,
				after
			});
			const message = find("td", byId(`postmessage_${pid}`)) ?? find("div", (values) => hasClass(values, "locked"));
			const attachments = find("div", (values) => hasClass(values, "pattl"));
			const number = find(void 0, byId(`postnum${pid}`));
			const floor = Number(plainText(inner(number && find("em", void 0, number)) ?? "") || NaN);
			const avatar = find(void 0, (values) => /^favatar\d+$/.test(values.id ?? ""));
			const author = avatar && find("div", (values) => hasClass(values, "authi"), avatar);
			const posted = find("em", byId(`authorposton${pid}`));
			const stamp = posted && findTag(html, "span", (values) => Boolean(values.title), within(posted));
			const date = stamp ? attributes(stamp).title : plainText(inner(posted) ?? "").replace(/^发表于\s*/, "");
			return {
				pid,
				floor: Number.isInteger(floor) && floor > 0 ? floor : 0,
				author: plainText(inner(author) ?? ""),
				date: parseForumDate(date, utcOffset),
				html: cleanBody((inner(message) ?? "") + (inner(attachments) ?? ""), pageUrl)
			};
		});
		const inside = (tag, name, where) => tag ? [...findTags(html, name, where, within(tag))] : [];
		const boards = inside(findTag(html, "div", byId("pt")), "a", (values) => /forum-\d+-\d+\.html|mod=forumdisplay/.test(values.href ?? ""));
		const spans = [...findTags(html, "span")];
		const count = (label) => {
			return spans.filter((_, index) => index > 0 && [label, `${label}:`].includes(inner(spans[index - 1])?.trim() ?? "")).map((span) => parseInt(inner(span) ?? "", 10)).find(Number.isInteger);
		};
		const pageCount = Number(/title="共\s*(\d+)\s*页"/.exec(source)?.[1] ?? 1);
		return {
			title: plainText(inner(findTag(html, "span", byId("thread_subject"))) ?? "") || void 0,
			forum: boards.length ? plainText(inner(boards[boards.length - 1]) ?? "") : void 0,
			tags: [...new Set(inside(findTag(html, "div", (values) => hasClass(values, "ptg")), "a").map((tag) => plainText(inner(tag) ?? "")).filter(Boolean))],
			views: count("查看"),
			replies: count("回复"),
			pages: Number.isInteger(pageCount) && pageCount > 0 ? pageCount : 1,
			posts
		};
	}
	function profileOf(config) {
		const api = record(config.api, "api");
		const metadata = isRecord(config.metadata) ? config.metadata : {};
		return {
			api,
			endpoint: textField(api.html_endpoint, "api.html_endpoint"),
			base: String(record(config.site, "site").base_url),
			offset: typeof metadata.utc_offset === "string" ? metadata.utc_offset : "+08:00",
			tags: Array.isArray(metadata.tags) ? metadata.tags.filter((tag) => typeof tag === "string") : []
		};
	}
	async function loadPage(threadId, page, fetcher, config, context) {
		const { endpoint, base, offset } = profileOf(config);
		const url = interpolate(endpoint, {
			base_url: base,
			thread_id: threadId,
			topic_id: threadId,
			page
		});
		const response = await request(fetcher, url, {
			...requestOptions(config, context),
			headers: { Accept: "text/html" }
		}, {
			stage: "thread",
			page
		});
		requireOk(response, "thread");
		return parseDiscuzPage(response.text, url, offset);
	}
	async function fetchDiscuzThreadState(threadId, fetcher, config, context = {}) {
		return { replies: (await loadPage(threadId, 1, fetcher, config, context)).replies };
	}
	async function fetchDiscuzContent(threadId, fetcher, config, context = {}) {
		const { api, tags } = profileOf(config);
		const delimiter = typeof config.delimiter === "string" ? config.delimiter : "---";
		const template = (key, fallback) => isRecord(config[key]) && typeof config[key].template === "string" ? config[key].template : fallback;
		const maxPages = typeof api.max_pages === "number" ? api.max_pages : 100;
		context.onProgress?.("Fetching thread page 1");
		const first = await loadPage(threadId, 1, fetcher, config, context);
		if (!first.posts.length) throw new ConversionError("INCOMPLETE_CONTENT", "No posts found on the thread page, the site may show a check or login page instead", {
			stage: "thread",
			page: 1
		});
		if (first.pages > maxPages) throw new ConversionError("PAGE_LIMIT", `Thread has ${first.pages} pages; the limit is ${maxPages}`, {
			stage: "thread",
			page: maxPages
		});
		const posts = new Map(first.posts.map((post) => [post.pid, post]));
		for (let page = 2; page <= first.pages; page++) {
			await pageDelay(api, context.signal);
			assertNotAborted(context.signal);
			context.onProgress?.(`Fetching thread page ${page} of ${first.pages}`);
			for (const post of (await loadPage(threadId, page, fetcher, config, context)).posts) posts.set(post.pid, post);
		}
		const ordered = [...posts.values()].map((post, index) => ({
			...post,
			floor: post.floor || index + 1
		})).sort((a, b) => a.floor - b.floor);
		const [opening, ...replies] = ordered;
		const parts = [bodyToMarkdown(opening.html, "html").trim()];
		if (replies.length) {
			parts.push(renderTemplate(template("comments_header", DEFAULT_HEADER$1), {
				count: replies.length,
				delimiter
			}).trim());
			for (const reply of replies) parts.push(renderTemplate(template("comment", DEFAULT_COMMENT$1), {
				index: reply.floor,
				author: reply.author,
				date: reply.date,
				content: bodyToMarkdown(reply.html, "html").trim(),
				delimiter
			}).trim());
		}
		const markdown = parts.map((part) => part.replace(/^[ \t]+$/gm, "").replace(/[ \t]+(?=\n\n|\n?$)/g, "").replace(/\n{3,}/g, "\n\n").trim()).filter(Boolean).join("\n\n");
		const metadata = { tags: [...new Set([
			...tags,
			...first.forum ? [first.forum] : [],
			...first.tags
		])] };
		if (first.title) metadata.title = first.title;
		if (opening.author) metadata.author = opening.author;
		if (opening.date) metadata.date = opening.date;
		if (typeof first.views === "number") metadata.views = first.views;
		metadata.replies = first.replies ?? replies.length;
		const last = ordered[ordered.length - 1];
		if (/^\d{4}-\d{2}-\d{2}T/.test(last.date)) metadata.updated = last.date;
		context.onMetadata?.(metadata);
		return `${markdown}\n`;
	}
	var devtoAdapter = {
		name: "Dev.to",
		urlPatterns: ["https://dev.to/*/*"],
		contentSelectors: ["#article-body", ".crayons-article__body"],
		removeSelectors: [".crayons-article__actions", ".crayons-sponsor"],
		extractMetadata: (doc) => {
			const author = doc.querySelector(".crayons-article__header__author a")?.textContent?.trim();
			const tags = Array.from(doc.querySelectorAll(".crayons-tag")).map((el) => el.textContent?.trim().replace("#", "") || "");
			return {
				author: author ?? void 0,
				tags: ["dev.to", ...tags]
			};
		}
	};
	function pageTitle(doc, profile) {
		for (const selector of profile.metadata?.title_selectors ?? []) {
			let text;
			try {
				text = doc.querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim();
			} catch {}
			if (text) return text;
		}
		return profile.metadata?.title_cleanup ? doc.title.replace(new RegExp(profile.metadata.title_cleanup), "").trim() : doc.title;
	}
	var counted = (part, count) => `${part}${count === void 0 ? "" : ` ×${count}`}`;
	function gapNotes(missing, template) {
		return template ? missing.map(({ part, count, reason }) => renderTemplate(template, {
			part: counted(part, count),
			reason
		})).join("\n\n") : "";
	}
	function describeGaps(reports) {
		const totals = new Map();
		for (const { part, reason, count } of reports.flatMap((report) => report?.missing ?? [])) {
			const key = JSON.stringify([part, reason]);
			const total = totals.get(key) ?? {
				part,
				reason
			};
			if (count !== void 0) total.count = (total.count ?? 0) + count;
			totals.set(key, total);
		}
		return [...totals.values()].map(({ part, reason, count }) => `${counted(part, count)} (${reason})`).join(", ");
	}
	var CODE = /(^|\n)(```|~~~)[^\n]*\n[\s\S]*?\n\2[ \t]*(?=\n|$)|`[^`\n]+`/g;
	function outsideCode(text, transform) {
		const codes = [];
		return transform(text.replace(CODE, (match, lead) => `${lead ?? ""}\uE000${codes.push(match.slice((lead ?? "").length)) - 1}\uE001`)).replace(/\uE000(\d+)\uE001/g, (_, index, offset, whole) => {
			const code = codes[Number(index)];
			const prefix = whole.slice(whole.lastIndexOf("\n", offset - 1) + 1, offset);
			return /^(?:> ?)+$/.test(prefix) ? code.replace(/\n/g, `\n${prefix}`) : code;
		});
	}
	var quoteLines = (body) => body.trim().split("\n").map((line) => line ? `> ${line}` : ">").join("\n");
	function quoteHeader(attributes, baseUrl) {
		if (!attributes) return "";
		const [name, ...rest] = attributes.split(",").map((part) => part.trim());
		const fields = Object.fromEntries(rest.map((part) => part.split(":").map((value) => value.trim())).filter((pair) => pair.length === 2));
		const link = fields.topic && /^\d+$/.test(fields.topic) ? ` [#${fields.post ?? 1}](${baseUrl}/t/${fields.topic}${fields.post && /^\d+$/.test(fields.post) ? `/${fields.post}` : ""})` : "";
		return name ? `**${name}**${link}:\n\n` : "";
	}
	function discourseToMarkdown(raw, baseUrl) {
		return outsideCode(raw, (text) => {
			let out = text.replace(/\]\(upload:\/\/([A-Za-z0-9]+(?:\.[A-Za-z0-9]+)?)\)/g, `](${baseUrl}/uploads/short-url/$1)`).replace(/\[([^\]\n|]+)\|attachment\]\(/g, "[$1](");
			const quote = /\[quote(?:="([^"\]]*)")?\]\s*\n?((?:(?!\[quote[=\]])[\s\S])*?)\n?\s*\[\/quote\]/i;
			for (let match = out.match(quote); match; match = out.match(quote)) {
				const block = `\n${quoteLines(quoteHeader(match[1], baseUrl) + match[2])}\n`;
				out = out.replace(match[0], () => block);
			}
			return out.replace(/\[details(?:=(?:"([^"\]]*)"|([^\]]*)))?\]\s*\n?([\s\S]*?)\n?\s*\[\/details\]/gi, (_, quoted, bare, body) => `<details>\n<summary>${(quoted ?? bare ?? "Details").trim() || "Details"}</summary>\n\n${body.trim()}\n\n</details>`).replace(/\[spoiler\]\s*\n([\s\S]*?)\n\s*\[\/spoiler\]/gi, (_, body) => `<details>\n<summary>Spoiler</summary>\n\n${body.trim()}\n\n</details>`).replace(/\[spoiler\]([\s\S]*?)\[\/spoiler\]/gi, "$1").replace(/\[poll\b[^\]]*\]\s*\n?/gi, "**Poll:**\n\n").replace(/\n?\s*\[\/poll\]/gi, "").replace(/\n{3,}/g, "\n\n");
		});
	}
	init_config();
	async function topicDetails(topicId, fetcher, config, options) {
		const api = record(config.api, "api");
		const site = record(config.site, "site");
		if (typeof api.json_endpoint !== "string") return { metadata: {} };
		try {
			const response = await request(fetcher, interpolate(api.json_endpoint, {
				base_url: String(site.base_url),
				topic_id: topicId
			}), {
				...options,
				headers: {
					...options.headers,
					Accept: "application/json"
				}
			}, { stage: "topic-json" });
			if (!response.ok) return { metadata: {} };
			const topic = JSON.parse(response.text);
			const metadata = {};
			if (typeof topic.title === "string" && topic.title.trim()) metadata.title = topic.title;
			const creator = isRecord(topic.details) && isRecord(topic.details.created_by) ? topic.details.created_by.username : void 0;
			if (typeof creator === "string") metadata.author = creator;
			if (typeof topic.created_at === "string") metadata.date = topic.created_at;
			const tags = Array.isArray(topic.tags) ? topic.tags.map((tag) => isRecord(tag) ? tag.name : tag).filter((tag) => typeof tag === "string" && !!tag) : [];
			const profileTags = isRecord(config.metadata) && Array.isArray(config.metadata.tags) ? config.metadata.tags.filter((tag) => typeof tag === "string") : [];
			if (tags.length || profileTags.length) metadata.tags = [...new Set([...profileTags, ...tags])];
			if (typeof topic.views === "number") metadata.views = topic.views;
			if (typeof topic.posts_count === "number") metadata.replies = Math.max(0, topic.posts_count - 1);
			if (typeof topic.like_count === "number") metadata.likes = topic.like_count;
			if (typeof topic.last_posted_at === "string") metadata.updated = topic.last_posted_at;
			const stream = readPath(topic, "post_stream.stream");
			return {
				metadata,
				listed: Array.isArray(stream) ? stream.length : void 0
			};
		} catch (error) {
			if (error?.name === "AbortError" || error?.code === "ABORTED" || stopsBatch(error)) throw error;
			return { metadata: {} };
		}
	}
	function postsReport(pages, listed, config) {
		const pattern = readPath(config, "snapshot.post_pattern");
		if (listed === void 0 || typeof pattern !== "string") return void 0;
		const posts = new Set(pages.flatMap((text) => [...text.matchAll(new RegExp(pattern, "gm"))].map((match) => match[1]))).size;
		if (!posts) return void 0;
		const missing = listed > posts ? [{
			part: "posts",
			count: listed - posts,
			reason: "the site lists them but did not send their text"
		}] : [];
		return {
			complete: !missing.length,
			posts: posts - 1,
			replies: 0,
			pages: pages.length,
			missing
		};
	}
	async function fetchDiscourseThreadState(topicId, fetcher, config, context = {}) {
		const api = record(config.api, "api");
		const site = record(config.site, "site");
		const options = requestOptions(config, context);
		const response = await request(fetcher, interpolate(textField(api.json_endpoint, "api.json_endpoint"), {
			base_url: String(site.base_url),
			topic_id: topicId
		}), {
			...options,
			headers: {
				...options.headers,
				Accept: "application/json"
			}
		}, { stage: "topic-json" });
		requireOk(response, "topic");
		let topic;
		try {
			topic = JSON.parse(response.text);
		} catch {
			throw new ConversionError("INVALID_RESPONSE", "Topic JSON is not valid JSON", { stage: "topic-json" });
		}
		if (!isRecord(topic)) throw new ConversionError("INVALID_RESPONSE", "Topic JSON is not an object", { stage: "topic-json" });
		return {
			replies: typeof topic.posts_count === "number" ? Math.max(0, topic.posts_count - 1) : void 0,
			updated: typeof topic.last_posted_at === "string" ? topic.last_posted_at : void 0
		};
	}
	async function fetchDiscourseRawContent(topicId, fetcher, config, context = {}) {
		const api = record(config.api, "api");
		const site = record(config.site, "site");
		const rawEndpoint = textField(api.raw_endpoint, "api.raw_endpoint");
		const maxPages = numberField(api.max_pages, "api.max_pages");
		const options = requestOptions(config, context);
		const separator = typeof config.page_separator === "string" ? config.page_separator : "\n\n---\n\n";
		const pages = [];
		const seen = new Set();
		const baseUrl = String(site.base_url);
		let listed;
		if (context.onMetadata) {
			context.onProgress?.("Fetching topic details");
			const details = await topicDetails(topicId, fetcher ?? fetchHttpFetcher, config, options);
			listed = details.listed;
			if (Object.keys(details.metadata).length) context.onMetadata(details.metadata);
		}
		for (let page = 1; page <= maxPages; page++) {
			assertNotAborted(context.signal);
			context.onProgress?.(`Fetching topic page ${page}`);
			const url = interpolate(rawEndpoint, {
				base_url: baseUrl,
				topic_id: topicId,
				page
			});
			const response = await request(fetcher ?? fetchHttpFetcher, url, options, {
				stage: "topic",
				page
			});
			requireOk(response, "topic");
			if (!response.text.trim()) {
				if (!pages.length) throw new ConversionError("INCOMPLETE_CONTENT", "Topic response contains no content", {
					stage: "topic",
					page
				});
				const report = postsReport(pages, listed, config);
				if (report) context.onMetadata?.({ report });
				const notes = gapNotes(report?.missing ?? [], blockTemplate(config, "not_included"));
				return (notes && `${notes}\n\n`) + pages.map((text) => discourseToMarkdown(text, baseUrl)).join(separator);
			}
			if (seen.has(response.text)) throw new ConversionError("REPEATED_PAGE", "Topic pagination returned a repeated page", {
				stage: "topic",
				page
			});
			seen.add(response.text);
			pages.push(response.text);
			if (page < maxPages) await pageDelay(api, context.signal);
		}
		throw new ConversionError("PAGE_LIMIT", "Topic page limit reached before an empty terminal page", {
			stage: "topic",
			page: maxPages
		});
	}
	init_config();
	var DEFAULT_COMMENT = "\n**#{index} {author}** · *{date}*\n\n{content}\n";
	var DEFAULT_HEADER = "\n\n{delimiter}\n\n## Replies ({count})\n";
	var DEFAULT_SUPPLEMENT = "\n\n### Supplement {index} · *{date}*\n\n{content}\n";
	function endpoint(config, key, threadId) {
		const api = record(config.api, "api");
		const site = record(config.site, "site");
		return interpolate(textField(api[key], `api.${key}`), {
			base_url: String(site.base_url),
			thread_id: threadId,
			topic_id: threadId
		});
	}
	function parseList(text, stage) {
		let parsed;
		try {
			parsed = JSON.parse(text);
		} catch {
			throw new ConversionError("INVALID_RESPONSE", `Malformed JSON during ${stage}`, { stage });
		}
		if (isRecord(parsed) && typeof parsed.message === "string") throw new ConversionError("API_REJECTED", parsed.message, { stage });
		if (!Array.isArray(parsed)) throw new ConversionError("INVALID_RESPONSE", `Expected a list during ${stage}`, { stage });
		return parsed;
	}
	async function fetchTopic(threadId, fetcher, config, context) {
		const response = await request(fetcher, endpoint(config, "thread_endpoint", threadId), requestOptions(config, context), { stage: "topic" });
		requireOk(response, "topic");
		const [topic] = parseList(response.text, "topic");
		if (!isRecord(topic)) throw new ConversionError("API_REJECTED", "Topic not found, or it needs a login to view", { stage: "topic" });
		return topic;
	}
	async function fetchV2exThreadState(threadId, fetcher, config, context = {}) {
		const topic = await fetchTopic(threadId, fetcher, config, context);
		return {
			replies: typeof topic.replies === "number" ? topic.replies : void 0,
			updated: typeof topic.last_touched === "number" ? dateField(topic.last_touched, "topic.last_touched") : void 0
		};
	}
	function absolute(html, base) {
		return html.replace(/(\s(?:href|src)=")(\/\/|\/)/g, (_, attr, prefix) => `${attr}${prefix === "//" ? "https://" : `${base}/`}`).replace(/<a\b[^>]*\shref="([^"]+)"[^>]*>\s*(<img\b[^>]*\ssrc="([^"]+)"[^>]*>)\s*<\/a>/gi, (whole, href, image, src) => href === src ? image : whole);
	}
	var html = (body, base) => bodyToMarkdown(absolute(body, base), "html").replace(/^[ \t]+$/gm, "").trim();
	var MEMBER = "/member/";
	var TAG = "/tag/";
	var decode = (value) => {
		try {
			return decodeURIComponent(value);
		} catch {
			return value;
		}
	};
	function stampDate(stamp) {
		const time = stamp ? Date.parse(stamp) : NaN;
		return Number.isFinite(time) ? new Date(time).toISOString() : stamp ?? "";
	}
	function parseV2exPage(source) {
		const page = scanHtml(source);
		const inner = (tag) => innerHtml(page, tag);
		const find = (name, className, inside) => findTag(page, name, (values) => hasClass(values, className), within(inside));
		const supplements = [];
		for (const block of findTags(page, "div", (values) => hasClass(values, "subtle"))) {
			const body = inner(find("div", "topic_content", block));
			const stamp = findTag(page, "span", (values) => Boolean(values.title), within(block));
			if (body !== void 0) supplements.push({
				date: stampDate(stamp && attributes(stamp).title),
				html: body
			});
		}
		const replies = [];
		for (const cell of findTags(page, "div", (values) => /^r_\d+$/.test(values.id ?? "") && hasClass(values, "cell"))) {
			const body = inner(find("div", "reply_content", cell));
			const floor = Number(inner(find("span", "no", cell)) || NaN);
			if (body === void 0 || !Number.isInteger(floor)) continue;
			const member = findTag(page, "a", (values) => (values.href ?? "").startsWith(MEMBER), within(cell));
			const ago = find("span", "ago", cell);
			replies.push({
				floor,
				author: member ? decode(attributes(member).href.slice(8)) : "",
				date: stampDate(ago && attributes(ago).title),
				html: body
			});
		}
		const tags = [...findTags(page, "a", (values) => hasClass(values, "tag") && (values.href ?? "").startsWith(TAG))].map((tag) => decode(attributes(tag).href.slice(5)));
		const pager = findTag(page, "input", (values) => hasClass(values, "page_input"));
		const pages = Number(pager ? attributes(pager).max : 1);
		return {
			supplements,
			tags: [...new Set(tags)],
			replies,
			pages: Number.isInteger(pages) && pages > 0 ? pages : 1
		};
	}
	async function pageReplies(threadId, fetcher, config, context) {
		const api = record(config.api, "api");
		const options = {
			...requestOptions(config, context),
			headers: { Accept: "text/html" }
		};
		const maxPages = typeof api.max_pages === "number" ? api.max_pages : 100;
		const load = async (page) => {
			context.onProgress?.(`Fetching topic page ${page}`);
			const response = await request(fetcher, interpolate(textField(api.html_endpoint, "api.html_endpoint"), {
				base_url: String(record(config.site, "site").base_url),
				thread_id: threadId,
				topic_id: threadId,
				page
			}), options, {
				stage: "page",
				page
			});
			requireOk(response, "page");
			return parseV2exPage(response.text);
		};
		let first;
		try {
			first = await load(1);
		} catch (error) {
			if (error instanceof ConversionError && error.code === "ABORTED") throw error;
			return { error: error instanceof Error ? error.message : String(error) };
		}
		if (first.pages > maxPages) throw new ConversionError("PAGE_LIMIT", `Topic has ${first.pages} pages; the limit is ${maxPages}`, {
			stage: "page",
			page: maxPages
		});
		const byFloor = new Map(first.replies.map((reply) => [reply.floor, reply]));
		for (let page = 2; page <= first.pages; page++) {
			await pageDelay(api, context.signal);
			for (const reply of (await load(page)).replies) byFloor.set(reply.floor, reply);
		}
		return {
			first,
			replies: [...byFloor.values()].sort((a, b) => a.floor - b.floor)
		};
	}
	async function apiReplies(threadId, fetcher, config, context) {
		context.onProgress?.("Fetching replies");
		const response = await request(fetcher, endpoint(config, "posts_endpoint", threadId), requestOptions(config, context), { stage: "replies" });
		requireOk(response, "replies");
		return parseList(response.text, "replies").filter(isRecord).sort((a, b) => Number(a.created) - Number(b.created)).map((reply, index) => ({
			floor: index + 1,
			author: isRecord(reply.member) && typeof reply.member.username === "string" ? reply.member.username : "",
			date: dateField(reply.created, "reply.created"),
			html: typeof reply.content_rendered === "string" ? reply.content_rendered : ""
		}));
	}
	async function fetchV2exContent(threadId, fetcher, config, context = {}) {
		const api = record(config.api, "api");
		const base = String(record(config.site, "site").base_url);
		const template = (key, fallback) => isRecord(config[key]) && typeof config[key].template === "string" ? config[key].template : fallback;
		const delimiter = typeof config.delimiter === "string" ? config.delimiter : "---";
		context.onProgress?.("Fetching topic");
		const topic = await fetchTopic(threadId, fetcher, config, context);
		const title = textField(topic.title, "topic.title");
		const replyCount = numberField(topic.replies ?? 0, "topic.replies");
		const notes = [];
		let page;
		let replies;
		if (typeof api.html_endpoint === "string") {
			assertNotAborted(context.signal);
			const result = await pageReplies(threadId, fetcher, config, context);
			page = result.first;
			replies = result.replies;
			if (result.error) notes.push(`> *The topic page could not be loaded (${result.error}): supplements are missing, and replies come from the API, which can lag behind the site.*`);
			else if (!replies?.length && replyCount > 0) {
				replies = void 0;
				notes.push("> *No replies were found on the topic page; they come from the API, which can lag behind the site.*");
			}
		}
		if (!replies && replyCount > 0) replies = await apiReplies(threadId, fetcher, config, context);
		assertNotAborted(context.signal);
		const author = isRecord(topic.member) && typeof topic.member.username === "string" ? topic.member.username : void 0;
		const node = isRecord(topic.node) && typeof topic.node.title === "string" ? topic.node.title : void 0;
		const parts = [typeof topic.content_rendered === "string" ? html(topic.content_rendered, base) : ""];
		page?.supplements.forEach((supplement, index) => parts.push(renderTemplate(template("supplement", DEFAULT_SUPPLEMENT), {
			index: index + 1,
			date: supplement.date,
			content: html(supplement.html, base),
			delimiter
		})));
		parts.push(...notes);
		if (replies?.length) {
			parts.push(renderTemplate(template("comments_header", DEFAULT_HEADER), {
				count: replies.length,
				delimiter
			}));
			for (const reply of replies) parts.push(renderTemplate(template("comment", DEFAULT_COMMENT), {
				index: reply.floor,
				author: reply.author,
				date: reply.date,
				content: html(reply.html, base),
				delimiter
			}));
		}
		const markdown = parts.map((part) => part.trim()).filter(Boolean).join("\n\n");
		const profileTags = isRecord(config.metadata) && Array.isArray(config.metadata.tags) ? config.metadata.tags.filter((tag) => typeof tag === "string") : [];
		const metadata = {
			title,
			tags: [...new Set([
				...profileTags,
				...node ? [node] : [],
				...page?.tags ?? []
			])],
			replies: replyCount
		};
		if (author) metadata.author = author;
		if (typeof topic.created === "number") metadata.date = dateField(topic.created, "topic.created");
		if (typeof topic.last_touched === "number") metadata.updated = dateField(topic.last_touched, "topic.last_touched");
		context.onMetadata?.(metadata);
		return `${markdown}\n`;
	}
	init_config();
	function attachmentsOf(item, mapping, fields) {
		const shape = fields.attachment;
		if (typeof mapping.attachments !== "string" || !isRecord(shape)) return void 0;
		const list = readPath(item, mapping.attachments);
		if (!Array.isArray(list)) return void 0;
		const files = new Map();
		for (const entry of list) {
			const id = typeof shape.id === "string" ? readPath(entry, shape.id) : void 0;
			const url = typeof shape.url === "string" ? readPath(entry, shape.url) : void 0;
			if (typeof id !== "string" && typeof id !== "number" || typeof url !== "string" || !/^https?:\/\//.test(url)) continue;
			const name = typeof shape.name === "string" ? readPath(entry, shape.name) : void 0;
			const image = typeof shape.image === "string" ? readPath(entry, shape.image) : void 0;
			files.set(String(id), {
				url,
				name: typeof name === "string" ? name : void 0,
				image: image === true || image === 1 || image === "1"
			});
		}
		return files;
	}
	function extrasOf(item, mapping) {
		if (!isRecord(mapping)) return [];
		return Object.entries(mapping).flatMap(([name, path]) => {
			const value = typeof path === "string" ? readAll(item, path) : void 0;
			return isBlank(value) ? [] : [[name, value]];
		});
	}
	function extendFrontmatter(frontmatter, extras) {
		if (!extras.length) return frontmatter;
		const lines = extras.map(([name, value]) => Array.isArray(value) ? `${name}:\n${value.map((entry) => `  - ${JSON.stringify(entry)}`).join("\n")}` : `${name}: ${JSON.stringify(value)}`);
		return frontmatter.replace(/\n---\s*$/, () => `\n${lines.join("\n")}\n---\n`);
	}
	function ratingsOf(item, fields, template) {
		const shape = fields.rating;
		if (!template || typeof fields.ratings !== "string" || !isRecord(shape)) return "";
		const list = readPath(item, fields.ratings);
		if (!Array.isArray(list)) return "";
		const read = (entry, key) => {
			const value = typeof shape[key] === "string" ? readPath(entry, shape[key]) : void 0;
			return isBlank(value) ? "" : String(value);
		};
		return list.map((entry) => renderTemplate(template, {
			author: read(entry, "author"),
			score: read(entry, "score"),
			content: read(entry, "reason")
		}).trimEnd()).join("\n");
	}
	function unresolvedAttachments(body, files) {
		return [...body.matchAll(/\[attach\]\s*(\d+)\s*\[\/attach\]/gi)].filter((match) => !files?.has(match[1])).length;
	}
	async function threadOptions(thread, threadId, config, fetcher, options, missing) {
		const api = record(config.api, "api");
		const fields = record(api.fields, "api.fields");
		const template = blockTemplate(config, "option");
		const shape = fields.option;
		if (!template || typeof api.options_endpoint !== "string" || typeof fields.has_options !== "string" || typeof fields.options !== "string" || !isRecord(shape)) return "";
		if (isBlank(readPath(thread, fields.has_options))) return "";
		try {
			const response = await request(fetcher, interpolate(api.options_endpoint, { thread_id: threadId }), options, { stage: "options" });
			requireOk(response, "options", record(api.response, "api.response"));
			const list = readPath(parseJson$1(response.text, record(api.response, "api.response"), "options"), fields.options);
			if (!Array.isArray(list)) throw new ConversionError("INVALID_RESPONSE", `Expected array at ${fields.options}`, { stage: "options" });
			const names = Array.isArray(config.options) ? config.options.filter(isRecord) : [];
			const lines = list.map((entry) => ({
				id: String(field(entry, "id", shape)),
				value: String(field(entry, "value", shape) ?? "")
			})).filter((entry) => entry.value !== "");
			const order = (id) => {
				const index = names.findIndex((name) => name.id === id);
				return index < 0 ? names.length : index;
			};
			const notice = isRecord(config.option) && typeof config.option.locked === "string" ? config.option.locked : "";
			let unnamed = 0;
			let locked = 0;
			const rendered = lines.sort((a, b) => order(a.id) - order(b.id)).map(({ id, value }) => {
				const name = names.find((entry) => entry.id === id);
				const values = isRecord(name?.values) ? name.values : void 0;
				const label = typeof name?.label === "string" ? name.label : void 0;
				if (label && name?.locked === true) {
					locked++;
					return renderTemplate(template, {
						label,
						value: notice
					}).trimEnd();
				}
				const text = values ? codedAnswer(values, value) : value;
				if (!label || typeof text !== "string") unnamed++;
				return renderTemplate(template, {
					label: label ?? id,
					value: typeof text === "string" ? text : value
				}).trimEnd();
			});
			if (locked) missing.push({
				part: "locked options",
				count: locked,
				reason: "the site shows these only after they are unlocked there"
			});
			if (unnamed) missing.push({
				part: "option names",
				count: unnamed,
				reason: "the profile has no name for these ids or codes; they are shown as sent"
			});
			return rendered.join("\n");
		} catch (error) {
			if (stopsBatch(error) || error instanceof ConversionError && error.code === "ABORTED") throw error;
			missing.push({
				part: "options",
				reason: error instanceof Error ? error.message : String(error)
			});
			return "";
		}
	}
	function codedAnswer(values, value) {
		const names = value.trim().split(/\s+/).map((code) => values[code]);
		return names.every((name) => typeof name === "string") ? names.join("、") : void 0;
	}
	async function fetchForumThreadState(threadId, fetcher, config, context = {}) {
		const api = record(config.api, "api");
		const fields = record(api.fields, "api.fields");
		const responseConfig = record(api.response, "api.response");
		const response = await request(fetcher, interpolate(textField(api.thread_endpoint, "api.thread_endpoint"), { thread_id: threadId }), requestOptions(config, context), { stage: "thread" });
		requireOk(response, "thread", responseConfig);
		const dataPath = textField(responseConfig.data_field, "api.response.data_field");
		const thread = record(readPath(parseJson$1(response.text, responseConfig, "thread"), dataPath), dataPath);
		return {
			replies: numberField(field(thread, "replies", fields), "thread.replies"),
			updated: dateField(field(thread, "updated_at", fields), "thread.updated_at")
		};
	}
	async function fetchForumApiContent(threadId, transport, config, onProgress, context = {}) {
		const api = record(config.api, "api");
		const fetcher = pacedFetcher(transport, api);
		const fields = record(api.fields, "api.fields");
		const postFields = record(fields.post, "api.fields.post");
		const responseConfig = record(api.response, "api.response");
		const options = requestOptions(config, context);
		const progress = onProgress ?? context.onProgress;
		const response = await request(fetcher, interpolate(textField(api.thread_endpoint, "api.thread_endpoint"), { thread_id: threadId }), options, { stage: "thread" });
		requireOk(response, "thread", responseConfig);
		const parsed = parseJson$1(response.text, responseConfig, "thread");
		const dataPath = textField(responseConfig.data_field, "api.response.data_field");
		const thread = record(readPath(parsed, dataPath), dataPath);
		const title = textField(field(thread, "title", fields), "thread.title");
		const author = textField(field(thread, "author", fields), "thread.author");
		const content = textField(field(thread, "content", fields), "thread.content");
		const postedAt = dateField(field(thread, "posted_at", fields), "thread.posted_at");
		const updatedAt = dateField(field(thread, "updated_at", fields), "thread.updated_at");
		const views = numberField(field(thread, "views", fields), "thread.views");
		const replies = numberField(field(thread, "replies", fields), "thread.replies");
		const favorites = numberField(field(thread, "favorites", fields) ?? 0, "thread.favorites");
		const format = textField(api.content_format, "api.content_format");
		const delimiter = typeof config.delimiter === "string" ? config.delimiter : "---";
		const metadata = record(config.metadata, "metadata");
		const site = record(config.site, "site");
		const source = interpolate(textField(metadata.source_url, "metadata.source_url"), {
			thread_id: threadId,
			base_url: String(site.base_url)
		});
		const bbcodeTags = Array.isArray(api.bbcode_tags) ? api.bbcode_tags.filter((tag) => typeof tag === "string") : void 0;
		const ratingTemplate = blockTemplate(config, "rating");
		const missing = [];
		let lostAttachments = 0;
		const hiddenLine = typeof api.hidden_pattern === "string" ? new RegExp(api.hidden_pattern, "gm") : void 0;
		let hidden = 0;
		const body = (item, text, mapping) => {
			const files = attachmentsOf(item, mapping, fields);
			lostAttachments += unresolvedAttachments(text, files);
			if (hiddenLine) hidden += [...text.matchAll(hiddenLine)].length;
			const ratings = ratingsOf(item, fields, ratingTemplate);
			return bodyToMarkdown(text, format, files, bbcodeTags) + (ratings ? `\n\n${ratings}` : "");
		};
		const stats = (item) => extrasOf(item, fields.post_extra).map(([name, value]) => ` · ${name} ${String(value)}`).join("");
		const threadForm = await threadOptions(thread, threadId, config, fetcher, options, missing);
		for (const [name] of extrasOf(thread, fields.unsupported)) missing.push({
			part: name,
			reason: "Markify cannot convert this part yet"
		});
		const notes = gapNotes(missing.filter(({ count }) => count === void 0), blockTemplate(config, "not_included"));
		const allPosts = [];
		const seen = new Set();
		const signatures = new Set();
		let complete = replies === 0;
		let pageCount = 0;
		if (replies > 0) {
			const maxPages = numberField(api.max_pages, "api.max_pages");
			const pageSize = numberField(api.page_size, "api.page_size");
			if (!Number.isInteger(maxPages) || maxPages < 1 || !Number.isInteger(pageSize) || pageSize < 1) throw new ConversionError("CONFIG_INVALID", "Pagination limits must be positive integers");
			const postsEndpoint = textField(api.posts_endpoint, "api.posts_endpoint");
			const postsPath = textField(responseConfig.posts_field, "api.response.posts_field");
			for (let page = 1; page <= maxPages; page++) {
				assertNotAborted(context.signal);
				progress?.(`Fetching comments page ${page}`);
				const postsResponse = await request(fetcher, interpolate(postsEndpoint, {
					thread_id: threadId,
					page_size: pageSize,
					order: String(api.order),
					page
				}), options, {
					stage: "comments",
					page
				});
				requireOk(postsResponse, "comments", responseConfig);
				const posts = readPath(parseJson$1(postsResponse.text, responseConfig, "comments"), postsPath);
				if (!Array.isArray(posts)) throw new ConversionError("INVALID_RESPONSE", `Expected array at ${postsPath}`, {
					stage: "comments",
					page
				});
				const ids = [];
				let newCount = 0;
				for (const value of posts) {
					const post = record(value, "post");
					const id = field(post, "id", postFields);
					if (typeof id !== "string" && typeof id !== "number" || String(id) === "") throw new ConversionError("INVALID_RESPONSE", "Missing post ID", {
						stage: "comments",
						page
					});
					const key = String(id);
					ids.push(key);
					if (!seen.has(key)) {
						seen.add(key);
						allPosts.push(post);
						newCount++;
					}
				}
				const signature = JSON.stringify(ids);
				if (posts.length && (signatures.has(signature) || newCount === 0)) throw new ConversionError("REPEATED_PAGE", "Comments pagination returned no new posts", {
					stage: "comments",
					page
				});
				signatures.add(signature);
				pageCount = page;
				if (posts.length < pageSize) {
					complete = true;
					break;
				}
			}
			if (!complete) throw new ConversionError("PAGE_LIMIT", "Comments page limit reached before a terminal page", {
				stage: "comments",
				page: pageCount
			});
		}
		assertNotAborted(context.signal);
		let comments = "";
		let exported = allPosts.length;
		let missingTotal = 0;
		let missingReason;
		if (allPosts.length) {
			const commentTemplate = textField(record(config.comment, "comment").template, "comment.template");
			const headerTemplate = textField(record(config.comments_header, "comments_header").template, "comments_header.template");
			const replyTemplate = isRecord(config.reply) && typeof config.reply.template === "string" ? config.reply.template : "> **{author}** - *{date}*\n>\n{content}\n";
			const replyToTemplate = blockTemplate(config, "reply_to");
			const replyTo = (reply, parent) => {
				const name = typeof postFields.reply_to === "string" ? readPath(reply, postFields.reply_to) : void 0;
				const target = typeof postFields.reply_to_id === "string" ? readPath(reply, postFields.reply_to_id) : void 0;
				if (!replyToTemplate || typeof name !== "string" || !name || target !== void 0 && String(target) === String(field(parent, "id", postFields))) return "";
				return renderTemplate(replyToTemplate, { author: name });
			};
			const gapTemplate = isRecord(config.replies_gap) && typeof config.replies_gap.template === "string" ? config.replies_gap.template : "> *{missing} more replies are not included ({reason}).*\n";
			if (api.order === "time_desc") allPosts.reverse();
			const rendered = [];
			const replyContext = {
				api,
				postFields,
				responseConfig,
				options,
				fetcher,
				threadId,
				signal: context.signal,
				progress
			};
			for (const [index, post] of allPosts.entries()) {
				const thread = await collectReplies(post, replyContext);
				exported += thread.replies.length;
				missingTotal += thread.missing;
				if (thread.missing) missingReason ??= thread.reason;
				let nested = thread.replies.map((reply) => renderTemplate(replyTemplate, {
					author: textField(field(reply, "author", postFields), "reply.author"),
					date: dateField(field(reply, "posted_at", postFields), "reply.posted_at"),
					content: quote(body(reply, textField(field(reply, "content", postFields), "reply.content", true), postFields)),
					id: String(field(reply, "id", postFields)),
					reply_to: replyTo(reply, post),
					stats: stats(reply),
					delimiter
				})).join("\n");
				if (thread.missing) nested += `${nested ? "\n" : ""}${renderTemplate(gapTemplate, {
					missing: thread.missing,
					reason: thread.reason ?? "not returned by the API"
				})}`;
				if (nested) nested += "\n";
				const values = {
					author: textField(field(post, "author", postFields), "post.author"),
					date: dateField(field(post, "posted_at", postFields), "post.posted_at"),
					content: body(post, textField(field(post, "content", postFields), "post.content", true), postFields),
					id: String(field(post, "id", postFields)),
					stats: stats(post),
					index: index + 1,
					delimiter,
					nested
				};
				rendered.push(commentTemplate.includes("{nested}") ? renderTemplate(commentTemplate, values) : renderTemplate(commentTemplate, values) + nested);
			}
			comments = renderTemplate(headerTemplate, {
				count: exported,
				delimiter
			}) + rendered.join("");
		}
		const downloadedAt = new Date().toISOString();
		const values = {
			title,
			author,
			posted_at: postedAt,
			updated_at: updatedAt,
			downloaded_at: downloadedAt,
			url: `[${title.replace(/[\\[\]]/g, "\\$&")}](${source})`,
			views,
			replies,
			favorites
		};
		const frontmatter = extendFrontmatter(renderFrontmatter(textField(record(config.frontmatter, "frontmatter").template, "frontmatter.template"), values), extrasOf(thread, fields.extra));
		const main = body(thread, content, fields) + (notes && `\n\n${notes}`);
		const result = renderTemplate(textField(record(config.document, "document").template, "document.template"), {
			...values,
			frontmatter,
			content: threadForm ? `${threadForm}\n\n${delimiter}\n\n${main}` : main,
			comments,
			delimiter,
			date: postedAt
		});
		if (missingTotal) missing.push({
			part: "nested replies",
			count: missingTotal,
			reason: missingReason ?? "not returned by the API"
		});
		if (hidden) missing.push({
			part: "hidden content",
			count: hidden,
			reason: "the site shows a notice instead, a login or more points may open it"
		});
		if (lostAttachments) missing.push({
			part: "attachments",
			count: lostAttachments,
			reason: "the API gives no address for them"
		});
		const report = {
			complete: !missing.length,
			posts: allPosts.length,
			replies: exported - allPosts.length,
			pages: pageCount,
			missing
		};
		context.onMetadata?.({
			title,
			author,
			id: threadId,
			source,
			date: postedAt,
			downloaded: downloadedAt,
			replies,
			updated: updatedAt,
			commentsExported: exported,
			commentsMissing: missingTotal,
			commentsPages: pageCount,
			report
		});
		return result;
	}
	function quote(markdown) {
		return markdown.split("\n").map((line) => line ? `> ${line}` : ">").join("\n");
	}
	async function collectReplies(post, context) {
		const { api, postFields } = context;
		const childPath = typeof postFields.children === "string" ? postFields.children : void 0;
		if (!childPath) return {
			replies: [],
			missing: 0
		};
		const preview = readPath(post, childPath);
		const replies = Array.isArray(preview) ? preview.filter(isRecord) : [];
		const counted = typeof postFields.children_count === "string" ? readPath(post, postFields.children_count) : void 0;
		const total = typeof counted === "number" && Number.isFinite(counted) ? counted : replies.length;
		let reason = total > replies.length ? context.denied : void 0;
		const postId = field(post, "id", postFields);
		if (!reason && total > replies.length && typeof api.nested_endpoint === "string" && (typeof postId === "string" || typeof postId === "number")) try {
			const seen = new Set(replies.map((reply) => String(field(reply, "id", postFields))));
			const pageSize = typeof api.page_size === "number" ? api.page_size : 20;
			const maxPages = typeof api.max_pages === "number" ? api.max_pages : 100;
			const postsPath = typeof context.responseConfig.nested_posts_field === "string" ? context.responseConfig.nested_posts_field : textField(context.responseConfig.posts_field, "api.response.posts_field");
			for (let page = 1; page <= maxPages && seen.size < total; page++) {
				context.progress?.(`Fetching replies to post ${postId}`);
				const url = interpolate(api.nested_endpoint, {
					post_id: String(postId),
					thread_id: context.threadId,
					page_size: pageSize,
					page
				});
				const response = await request(context.fetcher, url, context.options, {
					stage: "replies",
					page
				});
				if (response.status === 401 || response.status === 403) throw new ConversionError("ACCESS_DENIED", "login required", {
					stage: "replies",
					status: response.status
				});
				if (!response.ok) throw new ConversionError("HTTP_ERROR", `HTTP ${response.status}`, {
					stage: "replies",
					status: response.status
				});
				const items = readPath(parseJson$1(response.text, context.responseConfig, "replies"), postsPath);
				if (!Array.isArray(items)) throw new ConversionError("INVALID_RESPONSE", `Expected array at ${postsPath}`);
				let added = 0;
				for (const item of items.filter(isRecord)) {
					const key = String(field(item, "id", postFields));
					if (!seen.has(key)) {
						seen.add(key);
						replies.push(item);
						added++;
					}
				}
				if (items.length < pageSize || added === 0) break;
			}
		} catch (error) {
			assertNotAborted(context.signal);
			if (stopsBatch(error) || error instanceof ConversionError && error.code === "ABORTED") throw error;
			reason = error instanceof Error ? error.message : String(error);
			if (error instanceof ConversionError && error.code === "ACCESS_DENIED") context.denied = reason;
		}
		replies.sort((a, b) => Number(field(a, "posted_at", postFields)) - Number(field(b, "posted_at", postFields)));
		return {
			replies,
			missing: Math.max(0, total - replies.length),
			reason
		};
	}
	var defaultAdapter = {
		name: "Default",
		urlPatterns: ["*"],
		contentSelectors: [
			"article",
			"[role=\"main\"]",
			"main",
			".post-content",
			".article-content",
			".entry-content",
			"#content",
			".content"
		],
		removeSelectors: [
			"script",
			"style",
			"nav",
			"header",
			"footer",
			"aside",
			"iframe",
			".advertisement",
			".ads",
			".sidebar"
		]
	};
	init_config();
	init_routes();
	var contentEngines = {
		"forum-json": (id, fetcher, profile, context) => fetchForumApiContent(id, fetcher, profile, context?.onProgress, context),
		"discourse-raw": fetchDiscourseRawContent,
		"v2ex-api": fetchV2exContent,
		"reddit-json": fetchRedditContent,
		"discuz-html": fetchDiscuzContent
	};
	var stateEngines = {
		"forum-json": fetchForumThreadState,
		"discourse-raw": fetchDiscourseThreadState,
		"v2ex-api": fetchV2exThreadState,
		"reddit-json": fetchRedditThreadState,
		"discuz-html": fetchDiscuzThreadState
	};
	function fetchThreadState(id, fetcher, profile, context) {
		const engine = stateEngines[profile.engine];
		if (!engine) throw new ConversionError("CONFIG_INVALID", `Unknown engine: ${profile.engine}`);
		return engine(id, fetcher, profile, context);
	}
	function createProfileAdapter(profile) {
		return {
			id: profile.site.id,
			name: profile.site.name,
			config: profile,
			urlPatterns: profile.activation.matches,
			matchesUrl: (url) => classifyRoute(url, profile)?.kind === "thread",
			hasApi: true,
			includesFrontmatter: profile.engine === "forum-json",
			extractMetadata(doc, url) {
				const route = classifyRoute(url, profile);
				return {
					title: pageTitle(doc, profile),
					url,
					id: route?.id,
					tags: profile.metadata?.tags
				};
			},
			async fetchViaApi(url, fetcher, override, context) {
				const resolved = override ?? profile;
				const route = classifyRoute(url, resolved);
				if (route?.kind !== "thread" || !route.id) throw new ConversionError("UNSUPPORTED_ROUTE", `Expected ${resolved.site.id} thread route`);
				const engine = contentEngines[resolved.engine];
				if (!engine) throw new ConversionError("CONFIG_INVALID", `Unknown engine: ${resolved.engine}`);
				return engine(route.id, fetcher, resolved, context);
			}
		};
	}
	function getProfileAdapters() {
		return Object.values(getConfig().adapters).filter((p) => p.enabled).map(createProfileAdapter);
	}
	function findProfileAdapter(url) {
		const profiles = getConfig().adapters;
		const route = classifyRegistryRoute(url, profiles);
		return route?.kind === "thread" ? createProfileAdapter(profiles[route.profileId]) : null;
	}
	var builtInAdapters = [
		mediumAdapter,
		substackAdapter,
		wikipediaAdapter,
		githubAdapter,
		devtoAdapter,
		defaultAdapter
	];
	function getBuiltInAdapters() {
		return [...getProfileAdapters(), ...builtInAdapters];
	}
	function sanitizeFilename(filename) {
		return filename.replace(/[<>:"/\\|?*\x00-\x1F]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").substring(0, 200);
	}
	function formatDate(date = new Date()) {
		const part = (value) => String(value).padStart(2, "0");
		return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}`;
	}
	var yamlItem = (value) => typeof value === "string" && !/^[\p{L}\p{N}_][\p{L}\p{N}_ ./+-]*$/u.test(value) ? JSON.stringify(value) : String(value);
	function generateFrontmatter(metadata) {
		const lines = ["---"];
		if (metadata.title) lines.push(`title: ${JSON.stringify(String(metadata.title))}`);
		if (metadata.url) lines.push(`source: ${metadata.url}`);
		if (metadata.date) lines.push(`date: ${metadata.date}`);
		if (metadata.downloaded) lines.push(`downloaded: ${metadata.downloaded}`);
		if (metadata.author) lines.push(`author: ${JSON.stringify(String(metadata.author))}`);
		if (metadata.description) lines.push(`description: ${JSON.stringify(String(metadata.description))}`);
		if (metadata.tags && metadata.tags.length > 0) {
			lines.push("tags:");
			metadata.tags.forEach((tag) => lines.push(`  - ${yamlItem(tag)}`));
		}
		Object.keys(metadata).forEach((key) => {
			if (![
				"title",
				"url",
				"date",
				"downloaded",
				"author",
				"description",
				"tags",
				"source",
				"report"
			].includes(key)) {
				const value = metadata[key];
				if (value === void 0 || value === null) return;
				if (typeof value === "string") lines.push(`${key}: ${JSON.stringify(value)}`);
				else if (Array.isArray(value)) {
					lines.push(`${key}:`);
					value.forEach((item) => lines.push(`  - ${yamlItem(item)}`));
				} else lines.push(`${key}: ${value}`);
			}
		});
		lines.push("---");
		return lines.join("\n");
	}
	function extractMainContent(doc) {
		for (const selector of [
			"article",
			"[role=\"main\"]",
			"main",
			".post-content",
			".article-content",
			".entry-content",
			"#content",
			".content"
		]) {
			const element = doc.querySelector(selector);
			if (element) return element;
		}
		return doc.body;
	}
	function formatMessage(template, values) {
		return template.replace(/\{(\w+)\}/g, (match, key) => {
			return values[key] !== void 0 ? String(values[key]) : match;
		});
	}
	function replacePlaceholders(template, data) {
		let result = template;
		for (const [key, value] of Object.entries(data)) {
			const placeholder = new RegExp(`\\{${key}\\}`, "g");
			result = result.replace(placeholder, String(value || ""));
		}
		return result;
	}
	function applyDocumentTemplate(template, data) {
		return replacePlaceholders(template, data);
	}
	function applyFilenameTemplate(template, context) {
		const values = {
			date: context.date || formatDate(),
			title: context.title || "untitled",
			id: context.id || "",
			author: context.author || "",
			site: context.site || "",
			type: context.type || "",
			tagname: context.tagname || "",
			index: context.index || ""
		};
		let result = template.replace(/\{(\w+)\}/g, (match, key) => Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match);
		result = result.replace(/\s*-\s*-\s*/g, " - ");
		result = result.replace(/^[\s-]+|[\s-]+$/g, "");
		return sanitizeFilename(result);
	}
	var infoSink = (...args) => console.log(...args);
	var debugSink = (...args) => console.debug(...args);
	var Logger = class {
		level = 1;
		prefix;
		constructor(prefix = "Markify") {
			this.prefix = prefix;
		}
		setLevel(level) {
			this.level = level;
		}
		debug(message, ...args) {
			if (this.level <= 0) debugSink(`[${this.prefix}:DEBUG]`, message, ...args);
		}
		info(message, ...args) {
			if (this.level <= 1) infoSink(`[${this.prefix}]`, message, ...args);
		}
		warn(message, ...args) {
			if (this.level <= 2) console.warn(`[${this.prefix}:WARN]`, message, ...args);
		}
		error(message, ...args) {
			if (this.level <= 3) console.error(`[${this.prefix}:ERROR]`, message, ...args);
		}
	};
	var logger = new Logger("Markify");
	new Logger("Markify:Batch");
	new Logger("Markify:Adapter");
	async function fetchViaJinaReader(url, config, fetcher) {
		const jinaUrl = `https://r.jina.ai/${url}`;
		const headers = { "Accept": "application/json" };
		const token = config?.jinaToken ?? {}.JINA_TOKEN;
		if (token) headers["Authorization"] = `Bearer ${token}`;
		if (config?.targetSelector) headers["X-Target-Selector"] = config.targetSelector;
		if (config?.removeSelector) headers["X-Remove-Selector"] = config.removeSelector;
		if (config?.includeLinks === false) headers["X-Retain-Images"] = "none";
		logger.info(`Fetching via Jina Reader: ${jinaUrl}`);
		try {
			const response = await (fetcher ?? createDefaultFetcher()).get(jinaUrl, { headers });
			if (!response.ok) {
				logger.warn(`Jina Reader returned ${response.status} for ${url}`);
				return null;
			}
			try {
				const json = JSON.parse(response.text);
				if (json.data) return {
					content: json.data.content || "",
					title: json.data.title || "",
					url: json.data.url || url,
					description: json.data.description,
					source: "jina"
				};
			} catch {}
			const titleMatch = response.text.match(/^#\s+(.+)$/m);
			return {
				content: response.text,
				title: titleMatch?.[1] || "",
				url,
				source: "jina"
			};
		} catch (error) {
			logger.error("Jina Reader request failed:", error);
			return null;
		}
	}
	function createDefaultFetcher() {
		return { get: async (url, opts) => {
			const res = await fetch(url, { headers: opts?.headers });
			return {
				status: res.status,
				ok: res.ok,
				text: await res.text()
			};
		} };
	}
	var defaultConversion = {
		headingStyle: "atx",
		codeBlockStyle: "fenced",
		emDelimiter: "*",
		strongDelimiter: "**",
		linkStyle: "inlined",
		removeElements: [
			"script",
			"style",
			"nav",
			"header",
			"footer",
			"aside",
			"iframe"
		]
	};
	function createTurndownService(config) {
		const c = {
			...defaultConversion,
			...config
		};
		const service = new TurndownService({
			headingStyle: c.headingStyle,
			codeBlockStyle: c.codeBlockStyle,
			emDelimiter: c.emDelimiter,
			strongDelimiter: c.strongDelimiter,
			linkStyle: c.linkStyle
		});
		service.addRule("strikethrough", {
			filter: [
				"del",
				"s",
				"strike"
			],
			replacement: (content) => `~~${content}~~`
		});
		service.remove(c.removeElements || []);
		return service;
	}
	async function convert(options) {
		const { url, html, document: doc, adapterName, includeFrontmatter = true, templates, fetcher, signal, onProgress, metadataSnapshot, adapterConfig, conversion, strategy = "dom-only", readerConfig } = options;
		let adapter = null;
		const adapters = getBuiltInAdapters();
		if (adapterName) adapter = adapters.find((a) => a.name.toLowerCase() === adapterName.toLowerCase() || a.id === adapterName) ?? null;
		if (!adapter) adapter = findSiteAdapter(url, adapters);
		logger.info(`Using adapter: ${adapter?.name || "Default"}, strategy: ${strategy}`);
		const siteApiResult = await trySiteApi(adapter, url, fetcher, adapterConfig, signal, onProgress);
		if (siteApiResult !== null) {
			const pageMetadata = !metadataSnapshot && doc && adapter?.extractMetadata ? await adapter.extractMetadata(doc, url) : {};
			return buildResult(siteApiResult.markdown, adapter, url, templates, includeFrontmatter, adapter?.includesFrontmatter ?? false, {
				...pageMetadata,
				...metadataSnapshot,
				...siteApiResult.metadata
			}, adapterConfig);
		}
		if (strategy === "api-first" || strategy === "api-only") {
			const readerResult = await fetchViaJinaReader(url, {
				...readerConfig,
				targetSelector: readerConfig?.targetSelector ?? adapter?.contentSelectors?.join(", "),
				removeSelector: readerConfig?.removeSelector ?? adapter?.removeSelectors?.join(", ")
			}, fetcher);
			if (readerResult) {
				logger.info(`Jina Reader returned ${readerResult.content.length} chars`);
				let markdown = readerResult.content;
				if (adapter?.postProcess) markdown = adapter.postProcess(markdown);
				const metadata = {
					title: readerResult.title || "Untitled",
					url: readerResult.url,
					date: formatDate(),
					downloaded: formatDate(),
					description: readerResult.description
				};
				if (adapter?.extractMetadata && doc) {
					const adapterMeta = await adapter.extractMetadata(doc, url);
					Object.assign(metadata, adapterMeta);
				}
				if (adapter?.frontmatterFields) Object.assign(metadata, adapter.frontmatterFields);
				let finalContent = markdown;
				if (includeFrontmatter) finalContent = `${generateFrontmatter(metadata)}\n${markdown}`;
				return {
					markdown: finalContent,
					metadata,
					adapter: adapter?.name || "Jina Reader",
					filename: buildFilename(metadata, adapter, templates)
				};
			}
			if (strategy === "api-only") throw new Error(`No API available for ${url}. Site API not matched, Jina Reader failed. Use strategy 'api-first' to allow DOM fallback.`);
			logger.warn("Jina Reader failed, falling back to DOM parsing...");
		}
		return convertViaDom(options, adapter);
	}
	async function trySiteApi(adapter, url, fetcher, adapterConfig, signal, onProgress) {
		if (!adapter?.hasApi || !adapter?.fetchViaApi) return null;
		if (!fetcher) fetcher = { get: async (fetchUrl, opts) => {
			const res = await fetch(fetchUrl, {
				credentials: opts?.credentials ? "include" : "same-origin",
				headers: opts?.headers,
				signal: opts?.signal
			});
			return {
				status: res.status,
				ok: res.ok,
				text: await res.text()
			};
		} };
		logger.info(`Trying site API for ${adapter.name}...`);
		const { getAdapterConfig } = await Promise.resolve().then(() => (init_config(), config_exports));
		const resolvedConfig = adapterConfig ?? adapter.config ?? getAdapterConfig(adapter.id ?? adapter.name);
		let metadata = {};
		const result = await adapter.fetchViaApi(url, fetcher, resolvedConfig, {
			signal,
			onProgress,
			onMetadata: (value) => {
				metadata = {
					...metadata,
					...value
				};
			}
		});
		return result === null ? null : {
			markdown: result,
			metadata
		};
	}
	async function convertViaDom(options, adapter) {
		const { url, html, document: doc, includeFrontmatter = true, templates, conversion } = options;
		const turndownService = createTurndownService(conversion);
		let markdown;
		if (doc) {
			let contentElement;
			if (adapter?.contentSelectors) for (const selector of adapter.contentSelectors) {
				contentElement = doc.querySelector(selector);
				if (contentElement) break;
			}
			if (!contentElement) contentElement = extractMainContent(doc);
			let contentClone = contentElement.cloneNode(true);
			if (adapter?.removeSelectors) for (const selector of adapter.removeSelectors) {
				const elements = contentClone.querySelectorAll(selector);
				Array.from(elements).forEach((el) => el.remove());
			}
			if (adapter?.preProcess) contentClone = adapter.preProcess(contentClone);
			const htmlString = contentClone.outerHTML || contentClone.innerHTML || String(contentClone);
			markdown = turndownService.turndown(htmlString);
			if (adapter?.postProcess) markdown = adapter.postProcess(markdown);
		} else if (html) markdown = turndownService.turndown(html);
		else throw options.pageRefusal ?? new Error("DOM strategy requires either document or html to be provided");
		const metadata = await extractMetadataFromDoc(adapter, doc, url);
		let finalContent = markdown;
		if (includeFrontmatter && !adapter?.includesFrontmatter) {
			const frontmatter = generateFrontmatter(metadata);
			if (templates?.content?.header) finalContent = templates.content.header + finalContent;
			if (templates?.content?.footer) finalContent = finalContent + templates.content.footer;
			if (templates?.document?.enabled && templates?.document?.template) finalContent = applyDocumentTemplate(templates.document.template, {
				frontmatter,
				content: finalContent,
				...metadata
			});
			else finalContent = frontmatter ? `${frontmatter}\n${finalContent}` : finalContent;
		}
		return {
			markdown: finalContent,
			metadata,
			adapter: adapter?.name || "Default",
			filename: buildFilename(metadata, adapter, templates)
		};
	}
	async function buildResult(rawMarkdown, adapter, url, templates, includeFrontmatter, adapterIncludesFrontmatter, metadataSnapshot = {}, adapterConfig) {
		const metadata = {
			title: "Untitled",
			url,
			date: formatDate(),
			downloaded: formatDate(),
			...metadataSnapshot
		};
		let finalContent = rawMarkdown;
		if (includeFrontmatter && !adapterIncludesFrontmatter) finalContent = `${generateFrontmatter(metadata)}\n${rawMarkdown}`;
		return {
			markdown: finalContent,
			metadata,
			adapter: adapter?.name || "API",
			filename: buildFilename(metadata, adapter, templates, adapterConfig)
		};
	}
	function buildFilename(metadata, adapter, templates, adapterConfig) {
		return applyFilenameTemplate(adapterConfig?.filename.single ?? adapter?.config?.filename.single ?? templates?.filename?.single ?? "{title}", {
			title: metadata.title || "untitled",
			id: metadata.id,
			author: metadata.author,
			site: adapter?.id ?? adapter?.name,
			date: formatDate()
		});
	}
	async function extractMetadataFromDoc(adapter, doc, url) {
		const date = formatDate();
		let metadata = {
			title: doc?.title || "Untitled",
			url,
			date,
			downloaded: formatDate()
		};
		if (adapter?.extractMetadata && doc) {
			const customMetadata = await adapter.extractMetadata(doc, url);
			metadata = {
				...metadata,
				...customMetadata
			};
		} else if (doc) {
			const authorMeta = doc.querySelector("meta[name=\"author\"]");
			const descMeta = doc.querySelector("meta[name=\"description\"]");
			const keywordsMeta = doc.querySelector("meta[name=\"keywords\"]");
			if (authorMeta?.getAttribute("content")) metadata.author = authorMeta.getAttribute("content");
			if (descMeta?.getAttribute("content")) metadata.description = descMeta.getAttribute("content");
			const tags = (keywordsMeta?.getAttribute("content"))?.split(",").map((tag) => tag.trim()).filter((tag) => tag.length > 0) || ["web-clip"];
			metadata.tags = tags;
		}
		if (adapter?.frontmatterFields) metadata = {
			...metadata,
			...adapter.frontmatterFields
		};
		return metadata;
	}
	init_config();
	async function fetchThreadList(fetcher, profile, context = {}) {
		const watch = profile.watch;
		if (!watch) throw new ConversionError("CONFIG_INVALID", `${profile.site.name} has no [watch] section`);
		const { headers, ...options } = requestOptions(profile, context);
		const response = await request(fetcher, interpolate(watch.list_endpoint, { base_url: profile.site.base_url }), {
			...options,
			headers: {
				...headers,
				Accept: "application/json"
			}
		}, { stage: "list" });
		requireOk(response, "list");
		const items = readPath(parseJson$1(response.text, {}, "list"), watch.items);
		if (!Array.isArray(items)) throw new ConversionError("INVALID_RESPONSE", `Expected array at ${watch.items}`, { stage: "list" });
		return items.filter(isRecord).flatMap((item) => {
			const read = (path) => path ? readAll(item, path) : void 0;
			const count = (path) => {
				const value = read(path);
				return typeof value === "number" ? value : void 0;
			};
			const id = read(watch.fields.id);
			const title = read(watch.fields.title);
			if (isBlank(id) || typeof title !== "string" || !title.trim()) return [];
			const created = read(watch.fields.created);
			const tags = read(watch.fields.tags);
			return [{
				id: String(id),
				title: title.trim(),
				replies: count(watch.fields.replies),
				views: count(watch.fields.views),
				likes: count(watch.fields.likes),
				created: typeof created === "string" ? created : void 0,
				tags: Array.isArray(tags) ? tags.filter((tag) => typeof tag === "string") : []
			}];
		});
	}
	function matchWatchRules(threads, rules, now = Date.now()) {
		const reaches = (value, minimum) => minimum === void 0 || value !== void 0 && value >= minimum;
		return threads.flatMap((thread) => {
			const age = thread.created ? (now - Date.parse(thread.created)) / 36e5 : NaN;
			const rule = rules.find((entry) => (entry.text === void 0 || [thread.title, ...thread.tags].some((text) => new RegExp(entry.text, "iu").test(text))) && reaches(thread.replies, entry.min_replies) && reaches(thread.views, entry.min_views) && reaches(thread.likes, entry.min_likes) && (entry.max_age_hours === void 0 || age <= entry.max_age_hours));
			return rule ? [{
				...thread,
				rule: rule.name
			}] : [];
		});
	}
	var INLINE = new Set([
		"b",
		"i",
		"u",
		"s",
		"strike",
		"sub",
		"sup",
		"color",
		"backcolor",
		"size",
		"font",
		"url",
		"email"
	]);
	function bbcodeText(value, tags, quotes) {
		const names = tags.map((tag) => tag.replace(/[^\w]/g, "\\$&")).join("|");
		const dropped = [
			"img",
			"attach",
			"attachimg",
			...quotes ? [] : ["quote"]
		].join("|");
		return value.replace(new RegExp(`\\[(${dropped})\\b[^\\]]*\\][\\s\\S]*?\\[/\\1\\]`, "gi"), " ").replace(new RegExp(`\\[/?(${names})(?:=[^\\]]*)?\\]`, "gi"), (_, name) => INLINE.has(name.toLowerCase()) ? "" : " ");
	}
	function readableText(value, format, tags, options) {
		if (typeof value !== "string") return "";
		return (format === "html" ? plainText(value) : format === "bbcode" ? bbcodeText(value, tags, options.quotes) : value).replace(/\s+/g, " ").trim();
	}
	init_config();
	function isoDate(value) {
		const time = typeof value === "number" ? value * 1e3 : typeof value === "string" ? Date.parse(value) : NaN;
		return Number.isFinite(time) ? new Date(time).toISOString() : void 0;
	}
	function excerpt(value, config, tags) {
		const text = readableText(value, config.text_format, tags, { quotes: false });
		const characters = [...text];
		return characters.length > config.excerpt_length ? `${characters.slice(0, config.excerpt_length).join("").trimEnd()}…` : text;
	}
	function toReply(item, config, profile) {
		if (!isRecord(item)) return [];
		const read = (path) => path ? readPath(item, path) : void 0;
		const [thread, id, number] = [
			read(config.fields.thread_id),
			read(config.fields.id),
			read(config.fields.number)
		];
		const date = isoDate(read(config.fields.date));
		const threadId = config.thread_id_pattern ? new RegExp(config.thread_id_pattern).exec(String(thread))?.[1] : String(thread);
		if (isBlank(thread) || isBlank(id) || !threadId || !date || config.fields.number && isBlank(number)) return [];
		return [{
			id: String(id),
			threadId,
			date,
			text: excerpt(read(config.fields.text), config, profile.api.bbcode_tags ?? []),
			url: interpolate(config.reply_url, {
				base_url: profile.site.base_url,
				thread_id: threadId,
				id: String(id),
				number: String(number)
			})
		}];
	}
	var SIGNED_OUT = [401, 404];
	async function fetchOwnReplies(source, profile, known = { ids: new Set() }, context = {}) {
		const config = profile.replies;
		if (!config) throw new ConversionError("CONFIG_INVALID", `${profile.site.name} has no [replies] section`);
		const { headers, ...options } = requestOptions(profile, context);
		const fetcher = pacedFetcher(source, profile.api);
		const base_url = profile.site.base_url;
		const read = async (url, stage) => {
			const answer = await request(fetcher, url, {
				...options,
				headers: {
					...headers,
					Accept: "application/json"
				}
			}, { stage });
			if (SIGNED_OUT.includes(answer.status)) return void 0;
			requireOk(answer, stage);
			return parseJson$1(answer.text, {}, stage);
		};
		let account;
		if (config.account_endpoint) {
			const answer = await read(interpolate(config.account_endpoint, { base_url }), "account");
			const name = answer && readPath(answer, config.account_field);
			if (typeof name !== "string" && typeof name !== "number" || !name) return {
				signedOut: true,
				replies: []
			};
			account = String(name);
		}
		const ids = known.account === account ? known.ids : new Set();
		const replies = new Map();
		let offset = 0;
		let cursor = encodeURIComponent(config.first_cursor);
		for (let page = 1; page <= config.max_pages; page++) {
			const answer = await read(interpolate(config.list_endpoint, {
				base_url,
				account: encodeURIComponent(account ?? ""),
				offset,
				page,
				page_size: config.page_size,
				cursor
			}), "replies");
			if (!answer) return {
				account,
				signedOut: true,
				replies: []
			};
			const items = readPath(answer, config.items);
			if (!Array.isArray(items)) throw new ConversionError("INVALID_RESPONSE", `Expected array at ${config.items}`, { stage: "replies" });
			const found = items.flatMap((item) => toReply(item, config, profile));
			const fresh = found.filter((reply) => !replies.has(reply.id));
			for (const reply of fresh) replies.set(reply.id, reply);
			offset += items.length;
			const next = config.next_cursor ? readPath(answer, config.next_cursor) : void 0;
			const more = config.next_cursor ? typeof next === "string" && !!next || typeof next === "number" : items.length >= config.page_size;
			cursor = encodeURIComponent(String(next ?? ""));
			if (!more || !fresh.length || found.some((reply) => ids.has(reply.id))) break;
		}
		return {
			account,
			signedOut: false,
			replies: [...replies.values()].sort((a, b) => b.date.localeCompare(a.date))
		};
	}
	init_config();
	init_rules();
	var literal = (text) => text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
	function usedOn(pages, address) {
		return !pages.length || pages.some((page) => new RegExp(literal(page) + (/\w$/.test(page) ? "(?![\\w-])" : ""), "iu").test(address));
	}
	var read$1 = new Map();
	function readRule(when) {
		let rule = read$1.get(when);
		if (!rule) {
			const node = parseRule(when);
			read$1.set(when, rule = {
				node,
				post: fieldsOf$1(node).includes("post")
			});
		}
		return rule;
	}
	var active = (rules, address) => Object.entries(rules).filter(([, rule]) => rule.enabled && usedOn(rule.pages, address));
	function matchHideRules(rules, thread, address) {
		const facts = comparable(thread);
		let needsPost = false;
		for (const [id, { name, when }] of active(rules, address)) {
			const { node, post } = readRule(when);
			const { met, text = "" } = evaluateRule(node, facts);
			if (met) return { hit: {
				rule: id,
				name,
				text
			} };
			needsPost ||= met === void 0 && post && facts.post === void 0;
		}
		return needsPost ? { needsPost } : {};
	}
	function rulesNeedPosts(config, address) {
		return !!config.post && config.max_reads > 0 && active(config.rules, address).some(([, { when }]) => readRule(when).post);
	}
	async function fetchFirstPost(id, fetcher, profile, context = {}) {
		const { post } = profile.hide;
		if (!post) throw new ConversionError("CONFIG_INVALID", `${profile.site.name} has no [hide.post] section`);
		const response = profile.api.response ?? {};
		const answer = await request(fetcher, interpolate(post.endpoint, {
			base_url: profile.site.base_url,
			thread_id: encodeURIComponent(id)
		}), requestOptions(profile, context), { stage: "post" });
		requireOk(answer, "post", response);
		return readableText(post.text ? readPath(parseJson$1(answer.text, response, "post"), post.text) : answer.text, post.text_format, profile.api.bbcode_tags ?? [], { quotes: true }).slice(0, post.keep_length);
	}
	var src_exports = __exportAll({ applyFilenameTemplate: () => applyFilenameTemplate });
	init_config();
	init_rules();
	init_routes();
	var zh = typeof navigator !== "undefined" && /^zh\b/i.test(navigator.language);
	var t$1 = (english, chinese) => zh ? chinese : english;
	var escape = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
	function mountDialog(id, onEscape) {
		document.getElementById(id)?.remove();
		const element = document.createElement("div");
		element.id = id;
		element.setAttribute("data-markify-owned", id);
		const root = element.attachShadow({ mode: "open" });
		document.body.appendChild(element);
		const close = () => {
			document.removeEventListener("keydown", escapeKey, true);
			element.remove();
		};
		function escapeKey(event) {
			if (event.key !== "Escape") return;
			event.stopPropagation();
			(onEscape ?? close)();
		}
		document.addEventListener("keydown", escapeKey, true);
		return {
			element,
			root,
			close
		};
	}
	var DIALOG_STYLE = `
:host { all: initial; }
.overlay { position: fixed; inset: 0; background: rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center; z-index: 2147483646;
  font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif; color: #e5e7eb; }
.panel { background: #18181b; border: 1px solid #3f3f46; border-radius: 14px; width: min(680px, calc(100vw - 32px)); max-height: calc(100vh - 48px);
  display: flex; flex-direction: column; box-shadow: 0 24px 64px rgba(0,0,0,.5); }
header, footer { padding: 16px 20px; display: flex; gap: 12px; align-items: center; }
header { border-bottom: 1px solid #3f3f46; }
footer { border-top: 1px solid #3f3f46; justify-content: flex-end; }
h2 { margin: 0; font-size: 18px; color: #c4b5fd; flex: 1; }
main { padding: 4px 20px 16px; overflow-y: auto; }
section { padding: 14px 0; border-bottom: 1px solid #27272a; }
section:last-child { border-bottom: 0; }
h3 { margin: 0 0 10px; font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: #a1a1aa; }
label.row { display: grid; grid-template-columns: 170px 1fr; gap: 10px; align-items: center; margin: 8px 0; }
label.check { display: flex; gap: 8px; align-items: center; white-space: nowrap; }
input[type=text], input[type=number], select, textarea { box-sizing: border-box; width: 100%; padding: 7px 10px; border-radius: 8px; border: 1px solid #52525b;
  background: #27272a; color: #f4f4f5; font: inherit; }
textarea { min-height: 84px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
input::placeholder, textarea::placeholder { color: #71717a; }
.hint { color: #a1a1aa; font-size: 12px; margin: 4px 0 0; }
.preview { color: #a7f3d0; font-family: ui-monospace, monospace; font-size: 12px; }
.buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
button { padding: 8px 14px; border-radius: 8px; border: 1px solid #52525b; background: #3f3f46; color: #fafafa; font: inherit; cursor: pointer; }
button:hover { background: #52525b; }
button.primary { background: #7c3aed; border-color: #7c3aed; }
button.primary:hover { background: #6d28d9; }
button.danger { border-color: #7f1d1d; background: #450a0a; }
h4 { margin: 14px 0 0; font-size: 14px; color: #e4e4e7; }
.rule { margin: 8px 0; padding: 8px 12px; border: 1px solid #3f3f46; border-radius: 10px; }
.rule label.check { white-space: normal; }
.rule details { margin-top: 4px; font-size: 13px; }
.rule-head { display: flex; gap: 8px; align-items: center; }
.group { margin: 6px 0; padding: 8px 10px; border-radius: 8px; background: #202024; }
.group .group { background: #29292e; }
.group .group .group { background: #323238; }
.group-head { display: flex; gap: 8px; align-items: center; }
.group-head select { width: auto; max-width: 100%; }
.test { display: grid; grid-template-columns: 13em 10em 1fr auto; gap: 6px; align-items: start; margin-top: 6px; }
textarea.short { min-height: 34px; height: auto; }
button.small { padding: 5px 10px; font-size: 12px; }
[inert] { opacity: .5; }
.rule .error { margin: 6px 0; }
.rule .error:empty { display: none; }
.rule code { overflow-wrap: anywhere; }
.found { margin-top: 4px; font-size: 13px; }
.found .threads li { flex-direction: column; align-items: flex-start; gap: 2px; }
.found small { color: #a1a1aa; overflow-wrap: anywhere; }
.threads { margin: 8px 0 0; padding: 0; list-style: none; max-height: 260px; overflow-y: auto; }
.threads li { display: flex; gap: 10px; align-items: center; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #27272a; }
.threads a, .threads span { color: #c4b5fd; overflow-wrap: anywhere; }
.threads button { flex-shrink: 0; padding: 4px 10px; }
.error { color: #fca5a5; white-space: pre-wrap; flex: 1; font-size: 12px; }
details summary { cursor: pointer; color: #d4d4d8; }
@media (max-width: 560px) { label.row { grid-template-columns: 1fr; } .test { grid-template-columns: 1fr 1fr auto; } .test textarea { grid-column: 1 / -1; grid-row: 2; } }
`;
	var download_history_exports = __exportAll({
		clearHistory: () => clearHistory,
		getDownloadStats: () => getDownloadStats
	});
	function updateStatus(record, latest = record.check) {
		if (!latest) return {
			changed: false,
			checked: false
		};
		const newReplies = typeof latest.replies === "number" && typeof record.replies === "number" && latest.replies > record.replies ? latest.replies - record.replies : void 0;
		return {
			changed: (latest.updated ? Date.parse(latest.updated) > Date.parse(record.downloadedAt) : false) || newReplies !== void 0,
			newReplies,
			checked: true
		};
	}
	var STORAGE_KEY = "markify_download_history";
	var aliases = new Map();
	var writes$1 = Promise.resolve();
	var storage$1 = {
		getValue: async (key, fallback) => GM.getValue(key, fallback),
		setValue: (key, value) => GM.setValue(key, value)
	};
	function configureHistoryProfiles(profiles) {
		const next = new Map();
		for (const profile of profiles) for (const alias of [
			profile.site.id,
			...profile.site.name ? [profile.site.name] : [],
			...profile.site.aliases
		]) {
			const key = alias.toLowerCase();
			if (next.has(key) && next.get(key) !== profile.site.id) throw new Error(`Conflicting history alias: ${alias}`);
			next.set(key, profile.site.id);
		}
		aliases = next;
	}
	var canonical = (site) => aliases.get(site.toLowerCase()) ?? site;
	var keyFor = (id, site) => `${canonical(site)}:${id}`;
	function normalizeHistory(history) {
		const merged = {};
		for (const record of Object.values(history)) {
			if (!record || typeof record.id !== "string" || typeof record.site !== "string") continue;
			const key = keyFor(record.id, record.site);
			if (!merged[key] || record.downloadedAt >= merged[key].downloadedAt) merged[key] = {
				...record,
				site: canonical(record.site)
			};
		}
		return merged;
	}
	async function getDownloadHistory(store = storage$1) {
		return Object.values(normalizeHistory(await store.getValue(STORAGE_KEY, {})));
	}
	async function isDownloaded(id, site) {
		return (await getDownloadHistory()).some((record) => record.id === id && record.site === canonical(site));
	}
	function mutate(change, store, active = () => true) {
		const task = writes$1.catch(() => void 0).then(async () => {
			if (!active()) return;
			const history = await store.getValue(STORAGE_KEY, {});
			if (!active()) return;
			change(history);
			await store.setValue(STORAGE_KEY, history);
		});
		writes$1 = task;
		return task;
	}
	var snapshotOf$1 = (value) => ({
		...typeof value?.replies === "number" ? { replies: value.replies } : {},
		...typeof value?.updated === "string" && value.updated ? { updated: value.updated } : {}
	});
	async function markManyAsDownloaded(items, site, type, active = () => true, store = storage$1) {
		const downloadedAt = new Date().toISOString();
		await mutate((history) => {
			for (const item of items) history[keyFor(item.id, site)] = {
				id: item.id,
				title: item.title,
				...snapshotOf$1(item),
				site: canonical(site),
				type,
				downloadedAt
			};
		}, store, active);
	}
	async function markAsDownloaded(id, site, title, type, snapshot) {
		await markManyAsDownloaded([{
			id,
			title,
			...snapshot
		}], site, type);
	}
	async function recordCheck(id, site, latest) {
		let status;
		await mutate((history) => {
			for (const record of Object.values(history)) {
				if (!record || keyFor(record.id, record.site) !== keyFor(id, site)) continue;
				record.check = {
					at: new Date().toISOString(),
					...snapshotOf$1(latest)
				};
				status = updateStatus(record);
			}
		}, storage$1);
		return status;
	}
	async function removeDownload(id, site) {
		await mutate((history) => {
			for (const [key, record] of Object.entries(history)) if (keyFor(record.id, record.site) === keyFor(id, site)) delete history[key];
		}, storage$1);
	}
	async function clearSiteHistory(site) {
		await mutate((history) => {
			for (const [key, record] of Object.entries(history)) if (record && canonical(record.site) === canonical(site)) delete history[key];
		}, storage$1);
	}
	async function clearHistory() {
		await mutate((history) => {
			for (const key of Object.keys(history)) delete history[key];
		}, storage$1);
	}
	async function getDownloadStats() {
		const records = await getDownloadHistory();
		return {
			total: records.length,
			single: records.filter((r) => r.type === "single").length,
			batch: records.filter((r) => r.type === "batch").length
		};
	}
	var HISTORY_BACKUP_KIND = "markify-download-history";
	function isHistoryBackup(value) {
		return typeof value === "object" && value !== null && value.kind === "markify-download-history";
	}
	async function exportHistory(store = storage$1) {
		const records = (await getDownloadHistory(store)).sort((a, b) => a.downloadedAt.localeCompare(b.downloadedAt));
		return {
			kind: HISTORY_BACKUP_KIND,
			version: 1,
			exportedAt: new Date().toISOString(),
			records
		};
	}
	var isDate = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));
	var isCount = (value) => typeof value === "number" && Number.isInteger(value) && value >= 0;
	function cleanRecord(value) {
		if (typeof value !== "object" || value === null) return void 0;
		const entry = value;
		if (typeof entry.id !== "string" || !entry.id || typeof entry.site !== "string" || !entry.site || !isDate(entry.downloadedAt)) return void 0;
		const record = {
			id: entry.id,
			site: entry.site,
			title: typeof entry.title === "string" ? entry.title : entry.id,
			downloadedAt: entry.downloadedAt,
			type: entry.type === "batch" ? "batch" : "single"
		};
		if (isCount(entry.replies)) record.replies = entry.replies;
		if (isDate(entry.updated)) record.updated = entry.updated;
		const check = entry.check;
		if (check && typeof check === "object" && isDate(check.at)) record.check = {
			at: check.at,
			...isCount(check.replies) ? { replies: check.replies } : {},
			...isDate(check.updated) ? { updated: check.updated } : {}
		};
		return record;
	}
	function parseHistoryBackup(text) {
		let value;
		try {
			value = JSON.parse(text);
		} catch {
			throw new Error("This file is not JSON.");
		}
		if (!isHistoryBackup(value)) {
			const settings = typeof value === "object" && value !== null && "schema_version" in value;
			throw new Error(settings ? "This is a settings backup, not a download history. Import it in Settings." : "This is not a Markify download history file.");
		}
		const backup = value;
		if (backup.version !== 1) throw new Error(`Unsupported download history version: ${String(backup.version)}`);
		if (!Array.isArray(backup.records)) throw new Error("The download history file has no records.");
		const records = backup.records.map(cleanRecord).filter((record) => !!record);
		return {
			records,
			skipped: backup.records.length - records.length
		};
	}
	function mergeHistory(history, incoming) {
		const result = {
			added: 0,
			updated: 0,
			unchanged: 0
		};
		const existing = new Map(Object.entries(history).filter(([, record]) => record && typeof record.id === "string").map(([key, record]) => [keyFor(record.id, record.site), key]));
		for (const record of incoming) {
			const key = keyFor(record.id, record.site);
			const storedKey = existing.get(key);
			const current = storedKey ? history[storedKey] : void 0;
			if (!current) {
				history[key] = {
					...record,
					site: canonical(record.site)
				};
				existing.set(key, key);
				result.added++;
				continue;
			}
			const base = Date.parse(record.downloadedAt) > Date.parse(current.downloadedAt) ? {
				...record,
				site: canonical(record.site)
			} : current;
			const check = [current.check, record.check].filter((check) => !!check).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
			const next = {
				...base,
				...check ? { check } : {}
			};
			if (JSON.stringify(next) === JSON.stringify(current)) {
				result.unchanged++;
				continue;
			}
			if (storedKey !== key) delete history[storedKey];
			history[key] = next;
			result.updated++;
		}
		return result;
	}
	async function importHistory(text, store = storage$1) {
		const { records, skipped } = parseHistoryBackup(text);
		let result = {
			added: 0,
			updated: 0,
			unchanged: 0
		};
		await mutate((history) => {
			result = mergeHistory(history, records);
		}, store);
		return {
			...result,
			skipped
		};
	}
	var emptyTest = () => ({
		type: "test",
		field: "text",
		op: "contains",
		not: false,
		values: ""
	});
	var emptyGroup = () => ({
		type: "group",
		match: "any",
		items: [emptyTest()]
	});
	function itemOf(node) {
		if ("field" in node) return {
			type: "test",
			field: node.field,
			op: node.op,
			not: false,
			values: node.values.join("\n")
		};
		if ("all" in node) return {
			type: "group",
			match: "all",
			items: node.all.map(itemOf)
		};
		if ("any" in node) return {
			type: "group",
			match: "any",
			items: node.any.map(itemOf)
		};
		const inner = node.not;
		if ("field" in inner && ruleOperators[inner.op].kind === "text") return {
			...itemOf(inner),
			not: true
		};
		return {
			type: "group",
			match: "none",
			items: "any" in inner ? inner.any.map(itemOf) : [itemOf(inner)]
		};
	}
	function toForm(node) {
		const item = node ? itemOf(node) : emptyTest();
		return item.type === "group" ? item : {
			type: "group",
			match: "all",
			items: [item]
		};
	}
	function fromForm(item) {
		if (item.type === "group") {
			const nodes = item.items.map(fromForm).filter((node) => node !== void 0);
			if (!nodes.length) return void 0;
			return item.match === "none" ? { not: group("any", nodes) } : group(item.match, nodes);
		}
		const { field, op, not } = item;
		const operator = ruleOperators[op];
		const lines = item.values.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => operator.kind === "text" && operator.pattern ? /^\/(.+)\/$/.exec(line)?.[1] ?? line : line);
		if (!lines.length) return void 0;
		const test = {
			field,
			op,
			values: lines.map((line) => valueFor(op, line))
		};
		return not ? { not: test } : test;
	}
	var OWN_RULE = "user-";
	var newRuleId = () => `${OWN_RULE}${crypto.randomUUID().slice(0, 8)}`;
	var isRule = (rule) => rule.name !== void 0 || rule.pages !== void 0;
	var NAMED = 12;
	var say = (label) => t$1(label.en, label.zh);
	var lines = (text) => text.split("\n").map((line) => line.trim()).filter(Boolean);
	var L$4 = {
		name: t$1("Name of the rule", "规则名称"),
		inherited: t$1("Made for all sites; change it there.", "对所有站点生效的规则，要改内容请在上面选“所有站点”。"),
		conditions: t$1("Conditions", "条件"),
		hideWhen: t$1("Hide a thread when", "满足下面条件就隐藏："),
		match: {
			all: t$1("all of these are true", "全部满足"),
			any: t$1("any of these is true", "满足任意一个"),
			none: t$1("none of these is true", "一个都不满足")
		},
		field: t$1("What to look at", "看哪里"),
		op: t$1("How to compare", "怎么比较"),
		values: t$1("Words", "内容"),
		valuesHint: {
			text: t$1("words, one per line: any of them", "一行一个，出现任意一个就算"),
			pattern: t$1("regular expression, one per line", "正则表达式，一行一个"),
			number: t$1("number", "数字")
		},
		addTest: t$1("+ Condition", "+ 条件"),
		addGroup: t$1("+ Group", "+ 分组"),
		remove: t$1("Remove", "删除"),
		asText: t$1("As text", "文字写法"),
		textHint: t$1("The same rule. Join conditions with and, or, not and brackets: (title contains [\"a\", \"b\"] or post matches /c+/) and not replies > 100", "同一条规则的文字写法，用 and、or、not 和括号组合：(title contains [\"甲\", \"乙\"] or post matches /c+/) and not replies > 100"),
		fixText: t$1("Correct the text to use the conditions again.", "文字改对后才能继续用上面的条件。"),
		pages: t$1("Only on lists whose address contains", "只在网址包含这些的列表上"),
		pagesHint: t$1("One per line. Empty = every list.", "一行一个，留空 = 所有列表。"),
		onlyHere: t$1("Only this list", "只用于当前列表"),
		deleteRule: t$1("Delete this rule", "删除这条规则"),
		noList: t$1("Open Markify Settings on a list to see here what the rule would hide.", "在帖子列表页打开设置，这里会显示这条规则会隐藏哪些帖子。"),
		notHere: (address) => t$1(`Not used on the list behind this page (${address}).`, `当前列表（${address}）不在这条规则的范围内。`),
		would: (count, all) => t$1(`Hides ${count} of ${all} threads on the list behind this page`, `当前列表的 ${all} 个帖子里会隐藏 ${count} 个`),
		unread: (count) => t$1(`${count} more depend on their first post, which is read once the rule is saved.`, `还有 ${count} 个要看正文才知道，保存后会去读。`),
		notShown: (fields) => t$1(`Markify cannot tell here: ${fields}. A thread is not hidden for that; “${ruleFields.text.label.en}” may cover it.`, `在当前列表上分不出：${fields}，不会因此隐藏帖子。可以改用“${ruleFields.text.label.zh}”。`),
		kept: t$1("stays: you replied to it, or chose to always show it", "保留：你回复过，或选了一直显示"),
		more: (count) => t$1(`and ${count} more`, `还有 ${count} 个`)
	};
	function read(when) {
		if (!when.trim()) return { form: toForm() };
		try {
			return { form: toForm(parseRule(when)) };
		} catch (error) {
			if (error instanceof RuleSyntaxError) return {
				form: toForm(),
				error
			};
			throw error;
		}
	}
	var reason = (error) => say(error.text) + (error.at === void 0 ? "" : t$1(` (at character ${error.at + 1})`, `（第 ${error.at + 1} 个字符）`));
	var RuleEditor = class {
		options;
		drafts = new Map();
		off = new Map();
		constructor(options) {
			this.options = options;
			const { container, inherited, own } = options;
			for (const [id, rule] of Object.entries(inherited)) this.off.set(id, (own[id]?.enabled ?? rule.enabled) === false);
			for (const [id, rule] of Object.entries(own)) {
				if (inherited[id] || !isRule(rule)) continue;
				const when = rule.when ?? "";
				this.drafts.set(id, {
					enabled: rule.enabled !== false,
					name: rule.name ?? "",
					when,
					pages: rule.pages ?? [],
					...read(when)
				});
			}
			container.innerHTML = [...Object.entries(inherited).map(([id, rule]) => this.inheritedCard(id, rule)), ...[...this.drafts].map(([id, draft]) => this.card(id, draft))].join("");
			for (const id of this.drafts.keys()) this.preview(id);
			container.addEventListener("click", (event) => {
				const button = event.target.closest("[data-rule-action]");
				if (button && event.isTrusted) this.press(button);
			});
			container.addEventListener("input", (event) => this.typed(event.target));
			container.addEventListener("toggle", (event) => {
				const details = event.target;
				const id = this.idOf(details);
				if (details.dataset.part === "rule") options.open[details.open ? "add" : "delete"](id);
			}, true);
		}
		collect() {
			const { own, inherited } = this.options;
			const rules = { ...own };
			for (const [id, off] of this.off) {
				const { enabled: _, ...rest } = own[id] ?? {};
				const said = {
					...rest,
					...inherited[id].enabled === false === off ? {} : { enabled: !off }
				};
				if (Object.keys(said).length) rules[id] = said;
				else delete rules[id];
			}
			for (const [id, { enabled, name, when, pages }] of this.drafts) rules[id] = {
				enabled,
				name: name.trim(),
				when: when.trim(),
				pages
			};
			return rules;
		}
		problem() {
			for (const { name, error } of this.drafts.values()) if (error) return `${name || L$4.name}: ${reason(error)}`;
		}
		focus(id) {
			this.cardOf(id)?.querySelector("[data-rule-field=\"name\"]")?.focus();
		}
		cardOf(id) {
			return this.options.container.querySelector(`[data-rule="${id}"]`);
		}
		idOf(element) {
			return element.closest("[data-rule]").dataset.rule;
		}
		inheritedCard(id, rule) {
			return `<div class="rule" data-rule="${escape(id)}"><label class="check"><input type="checkbox" data-rule-field="enabled" ${this.off.get(id) ? "" : "checked"}> <span>${escape(rule.name ?? id)}</span></label>
            <p class="hint"><code>${escape(rule.when)}</code></p><p class="hint">${L$4.inherited}</p></div>`;
		}
		card(id, draft) {
			const { open, list } = this.options;
			return `<div class="rule" data-rule="${escape(id)}"><div class="rule-head"><input type="checkbox" data-rule-field="enabled" aria-label="${escape(draft.name || L$4.name)}" ${draft.enabled ? "checked" : ""}>
                <input type="text" data-rule-field="name" value="${escape(draft.name)}" placeholder="${escape(L$4.name)}" aria-label="${escape(L$4.name)}"></div>
            <details data-part="rule" ${open.has(id) ? "open" : ""}><summary>${L$4.conditions}</summary>
                <p class="hint">${L$4.hideWhen}</p>
                <div data-part="form">${this.groupHtml(draft.form, "")}</div>
                <details data-part="text" ${draft.error ? "open" : ""}><summary>${L$4.asText}</summary>
                    <textarea data-rule-field="when" spellcheck="false" aria-label="${escape(L$4.asText)}">${escape(draft.when)}</textarea><p class="hint">${escape(L$4.textHint)}</p></details>
                <p class="error" role="status" data-part="error"></p>
                <label class="row"><span>${L$4.pages}</span><span><textarea class="short" data-rule-field="pages" spellcheck="false">${escape(draft.pages.join("\n"))}</textarea>
                    <span class="hint">${L$4.pagesHint}</span>${list ? ` <button type="button" class="small" data-rule-action="here">${L$4.onlyHere}</button>` : ""}</span></label>
                <div class="buttons"><button type="button" class="danger" data-rule-action="delete">${L$4.deleteRule}</button></div></details>
            <div class="found" data-part="preview"></div></div>`;
		}
		groupHtml(group, path) {
			const inner = (index) => path ? `${path}.${index}` : String(index);
			return `<div class="group" data-path="${path}"><div class="group-head"><select data-form="match" aria-label="${escape(L$4.conditions)}">${Object.entries(L$4.match).map(([value, label]) => `<option value="${value}" ${group.match === value ? "selected" : ""}>${escape(label)}</option>`).join("")}</select>
                ${path ? `<button type="button" class="small" data-rule-action="remove" aria-label="${escape(L$4.remove)}" title="${escape(L$4.remove)}">✕</button>` : ""}</div>
            ${group.items.map((item, index) => item.type === "group" ? this.groupHtml(item, inner(index)) : this.testHtml(item, inner(index))).join("")}
            <div class="buttons"><button type="button" class="small" data-rule-action="add-test">${L$4.addTest}</button><button type="button" class="small" data-rule-action="add-group">${L$4.addGroup}</button></div></div>`;
		}
		testHtml(test, path) {
			const fields = ruleFieldNames.map((name) => `<option value="${name}" ${test.field === name ? "selected" : ""}>${escape(say(ruleFields[name].label))}</option>`).join("");
			const ops = operatorsFor(test.field).flatMap((name) => {
				const operator = ruleOperators[name];
				const option = (value, text, selected) => `<option value="${escape(value)}" ${selected ? "selected" : ""}>${escape(text)}</option>`;
				return [option(name, say(operator.label), test.op === name && !test.not), ...operator.kind === "text" ? [option(`not ${name}`, say(operator.not), test.op === name && test.not)] : []];
			}).join("");
			const operator = ruleOperators[test.op];
			const hint = operator.kind === "number" ? L$4.valuesHint.number : operator.pattern ? L$4.valuesHint.pattern : L$4.valuesHint.text;
			const rows = Math.min(8, Math.max(1, test.values.split("\n").length));
			return `<div class="test" data-path="${path}"><select data-form="field" aria-label="${escape(L$4.field)}">${fields}</select><select data-form="op" aria-label="${escape(L$4.op)}">${ops}</select>
            <textarea class="short" rows="${rows}" data-form="values" spellcheck="false" placeholder="${escape(hint)}" aria-label="${escape(L$4.values)}">${escape(test.values)}</textarea>
            <button type="button" class="small" data-rule-action="remove" aria-label="${escape(L$4.remove)}" title="${escape(L$4.remove)}">✕</button></div>`;
		}
		press(button) {
			const id = this.idOf(button);
			const draft = this.drafts.get(id);
			const action = button.dataset.ruleAction;
			if (action === "delete") {
				this.drafts.delete(id);
				delete this.options.own[id];
				this.cardOf(id).remove();
				return;
			}
			if (action === "here") {
				draft.pages = [this.options.list.address.split("?")[0]];
				this.cardOf(id).querySelector("[data-rule-field=\"pages\"]").value = draft.pages[0];
				this.preview(id);
				return;
			}
			const path = button.closest("[data-path]").dataset.path;
			let focus;
			if (action === "remove") {
				const [parent, index] = [path.split(".").slice(0, -1).join("."), Number(path.split(".").at(-1))];
				const group = partAt(draft.form, parent);
				group.items.splice(index, 1);
				if (!parent && !group.items.length) group.items.push(emptyTest());
				focus = `[data-path="${parent}"] > .buttons button`;
			} else {
				const group = partAt(draft.form, path);
				group.items.push(action === "add-group" ? emptyGroup() : emptyTest());
				focus = `[data-path="${path ? `${path}.` : ""}${group.items.length - 1}"] select`;
			}
			this.redraw(id, focus);
			this.fromForm(id);
		}
		typed(input) {
			const id = this.idOf(input);
			const key = input.dataset.ruleField;
			const draft = this.drafts.get(id);
			if (!draft) {
				if (key === "enabled") this.off.set(id, !input.checked);
				return;
			}
			if (key === "enabled") draft.enabled = input.checked;
			else if (key === "name") draft.name = input.value;
			else if (key === "pages") draft.pages = lines(input.value);
			else if (key === "when") {
				draft.when = input.value;
				Object.assign(draft, { error: void 0 }, read(input.value));
				if (!draft.error) this.redraw(id);
			} else {
				this.formChanged(id, draft, input);
				return;
			}
			this.preview(id);
		}
		formChanged(id, draft, input) {
			const path = input.closest("[data-path]").dataset.path;
			const part = partAt(draft.form, path);
			const key = input.dataset.form;
			if (part.type === "group") part.match = input.value;
			else if (key === "values") part.values = input.value;
			else {
				if (key === "field") {
					part.field = input.value;
					const fitting = operatorsFor(part.field);
					if (!fitting.includes(part.op)) Object.assign(part, {
						op: fitting[0],
						not: false
					});
				} else Object.assign(part, {
					op: input.value.replace(/^not /, ""),
					not: input.value.startsWith("not ")
				});
				this.redraw(id, `[data-path="${path}"] [data-form="${key}"]`);
			}
			this.fromForm(id);
		}
		redraw(id, focus) {
			const place = this.cardOf(id).querySelector("[data-part=\"form\"]");
			place.innerHTML = this.groupHtml(this.drafts.get(id).form, "");
			if (focus) place.querySelector(focus)?.focus();
		}
		fromForm(id) {
			const draft = this.drafts.get(id);
			try {
				const node = fromForm(draft.form);
				draft.when = node ? formatRule(node) : "";
				draft.error = void 0;
				this.cardOf(id).querySelector("[data-rule-field=\"when\"]").value = draft.when;
			} catch (error) {
				if (!(error instanceof RuleSyntaxError)) throw error;
				draft.error = error;
			}
			this.preview(id, true);
		}
		preview(id, fromForm = false) {
			const card = this.cardOf(id), draft = this.drafts.get(id);
			const part = (name) => card.querySelector(`[data-part="${name}"]`);
			part("error").textContent = draft.error ? `${reason(draft.error)}${fromForm ? "" : ` ${L$4.fixText}`}` : "";
			part("form").inert = !!draft.error && !fromForm;
			part("preview").innerHTML = draft.error || !draft.when.trim() ? "" : this.found(parseRule(draft.when), draft);
		}
		found(node, { when, pages }) {
			const { list } = this.options;
			const hint = (text) => `<p class="hint">${escape(text)}</p>`;
			if (!list) return hint(L$4.noList);
			if (!usedOn(pages, list.address)) return hint(L$4.notHere(list.address));
			const only = { rule: {
				enabled: true,
				name: "rule",
				when,
				pages
			} };
			const answers = list.rows.map((row) => ({
				...row,
				...matchHideRules(only, row.facts, list.address)
			}));
			const hits = answers.filter((row) => row.hit);
			const hidden = hits.filter((row) => !row.kept);
			const unread = answers.filter((row) => row.needsPost && !row.kept && !row.asked).length;
			const missing = fieldsOf$1(node).filter((name) => name !== "post" && list.rows.length && list.rows.every((row) => row.facts[name] === void 0));
			const named = hits.slice(0, NAMED).map(({ title, hit, kept }) => {
				const why = kept ? L$4.kept : hit.text;
				return `<li><span>${escape(title)}</span>${why && why !== title ? `<small>${escape(why)}</small>` : ""}</li>`;
			}).join("");
			return `${hits.length ? `<details><summary>${L$4.would(hidden.length, list.rows.length)}</summary><ul class="threads">${named}</ul>${hits.length > NAMED ? hint(L$4.more(hits.length - NAMED)) : ""}</details>` : hint(L$4.would(0, list.rows.length))}
            ${unread ? hint(L$4.unread(unread)) : ""}${missing.length ? hint(L$4.notShown(missing.map((name) => say(ruleFields[name].label)).join(t$1(", ", "、")))) : ""}`;
		}
	};
	function partAt(form, path) {
		return path ? path.split(".").reduce((part, index) => part.items[Number(index)], form) : form;
	}
	init_config();
	var TEMPLATE_BLOCKS = [
		"document",
		"frontmatter",
		"comments_header",
		"comment",
		"reply",
		"replies_gap",
		"supplement"
	];
	var FILENAMES = [
		"single",
		"batch_item",
		"batch"
	];
	var SAMPLE = {
		title: "示例标题 Example",
		id: "12345",
		author: "author",
		date: "2026-01-01",
		index: "001",
		type: "category",
		tagname: "tag"
	};
	var L$3 = {
		title: t$1("Markify Settings", "Markify 设置"),
		scope: t$1("Applies to", "应用于"),
		allSites: t$1("All sites (defaults)", "所有站点（默认）"),
		thisSite: t$1("this page", "当前页面"),
		enabled: t$1("Enable Markify on this site", "在此站点启用 Markify"),
		enabledHint: t$1("Off: no buttons or checkboxes here until you turn it back on (the menu stays).", "关闭后此站点不显示按钮和复选框（菜单仍可用）。"),
		replies: t$1("Threads I replied to", "我回复过的帖子"),
		repliesOn: t$1("Mark them on lists", "在列表上标出"),
		on: t$1("On", "开"),
		off: t$1("Off", "关"),
		repliesIcon: t$1("Mark", "标记图标"),
		repliesNumbers: {
			max_shown: t$1("Replies shown on the card", "卡片上显示几条回复"),
			refresh_minutes: t$1("Read again after (minutes)", "隔多久重新读取（分钟）"),
			retry_minutes: t$1("Wait after a rate limit (minutes)", "被限流后等多久（分钟）"),
			max_pages: t$1("Pages read the first time", "首次读取几页"),
			excerpt_length: t$1("Characters kept per reply", "每条回复保留多少字")
		},
		repliesHint: t$1("Hover or tap the mark to read your replies. They are read from the site and kept on this device only.", "悬停或点一下标记可看你的回复。内容从网站读取，只保存在这台设备上。"),
		hide: t$1("Hide threads", "隐藏帖子"),
		hideHint: t$1("🙈 on a row hides that thread. Hidden threads are counted in the panel at the bottom right of a list; click there to see them with the reason and bring them back.", "点帖子旁的 🙈 就不再显示它。列表右下角会写隐藏了几个，点一下能看到它们和隐藏的原因，也能恢复。"),
		hideOn: t$1("Hide button and rules", "隐藏按钮和规则"),
		hideIcon: t$1("Button", "按钮图标"),
		hideNumbers: {
			max_reads: t$1("Posts read per visit to a list", "每次打开列表最多读几个帖子"),
			retry_minutes: t$1("Wait after a rate limit (minutes)", "被限流后等多久（分钟）")
		},
		readsHint: t$1("Only for rules that look at the first post, and only when the list leaves the answer open: one request per thread, once. 0 = never.", "只有条件里用到正文的规则才会读，而且只在列表上看不出结果时读：每个帖子请求一次，读过的不再读。0 = 不读。"),
		rules: t$1("Rules", "规则"),
		rulesHint: t$1("A thread that meets a rule is hidden, unless you replied to it or chose to always show it.", "符合规则的帖子会隐藏。你回复过的，或选了“一直显示”的，不会隐藏。"),
		rulesAllSites: t$1("Rules made here work on every site.", "这里建的规则对所有站点有效。"),
		ruleAdd: t$1("Add a rule", "添加规则"),
		rulesCopy: t$1("Copy these rules", "复制这些规则"),
		rulesPaste: t$1("Add copied rules", "导入规则"),
		rulesPasteHint: t$1("Paste copied rules here. A rule with the same name is replaced. Nothing is stored until you save.", "在此粘贴复制的规则。同名的规则会被替换，点保存后才生效。"),
		rulesShare: t$1("Copy or paste rules", "导出和导入规则"),
		rulesCopied: (count) => t$1(`${count} rules copied`, `已复制 ${count} 条规则`),
		rulesPasted: (count) => t$1(`${count} rules added. Save to use them.`, `已导入 ${count} 条规则，点保存后生效。`),
		ruleIncomplete: t$1("A rule needs a name and at least one condition.", "规则要有名称，并且至少填一个条件。"),
		hiddenList: (count) => t$1(`Threads you hid (${count})`, `你手动隐藏的帖子（${count}）`),
		hiddenMore: (count) => t$1(`${count} older ones are not listed`, `还有更早的 ${count} 个没有列出`),
		showAgain: t$1("Show again", "恢复显示"),
		filenames: t$1("File names", "文件名"),
		single: t$1("Single thread", "单个帖子"),
		batchItem: t$1("File inside a ZIP", "ZIP 内的文件"),
		batch: t$1("ZIP archive", "ZIP 压缩包"),
		inherit: t$1("Empty = use", "留空 = 使用"),
		preview: t$1("Preview", "预览"),
		placeholders: t$1("Placeholders", "可用占位符"),
		network: t$1("Network", "网络"),
		timeout: t$1("Request timeout (seconds)", "请求超时（秒）"),
		templates: t$1("Templates (advanced)", "模板（高级）"),
		templatesHint: t$1("Empty = the built-in template shown in grey.", "留空 = 使用灰色显示的内置模板。"),
		agent: t$1("AI Console API", "AI 控制台 API"),
		agentOn: t$1("On: agents with this site's token can export through window.markify.", "已开启：持有本站令牌的 AI 可通过 window.markify 导出。"),
		agentOff: t$1("Off.", "已关闭。"),
		agentCopy: t$1("Copy token (turns it on)", "复制令牌（同时开启）"),
		agentRevoke: t$1("Turn off and revoke", "关闭并吊销令牌"),
		history: t$1("Download history", "下载记录"),
		historyCount: (all, site) => site === void 0 ? t$1(`${all} downloads`, `共 ${all} 条`) : t$1(`${site} on this site, ${all} in total`, `本站 ${site} 条，共 ${all} 条`),
		clearSite: t$1("Clear this site", "清除本站记录"),
		clearAll: t$1("Clear all", "清除全部记录"),
		manageHistory: t$1("Manage and check for updates…", "管理与检查更新…"),
		resetButton: t$1("Reset button position", "重置按钮位置"),
		config: t$1("Settings backup", "设置备份"),
		configHint: t$1("The settings on this page and the threads you hid. Importing adds hidden threads to those already here. The download history is backed up separately, on the Download History page.", "包含本页的设置和你手动隐藏的帖子，导入时隐藏的帖子会合并。下载记录单独备份，在“下载记录”页面导出/导入。"),
		historyBackup: t$1("Back up download history…", "备份下载记录…"),
		export: t$1("Copy settings (JSON)", "复制设置（JSON）"),
		import: t$1("Import settings", "导入设置"),
		importHint: t$1("Paste copied settings JSON here, then Import settings", "在此粘贴复制的设置 JSON，然后点“导入设置”"),
		notSettings: t$1("This is a download history backup, not settings. Import it on the Download History page.", "这是下载记录备份，不是设置。请在“下载记录”页面导入。"),
		resetSite: t$1("Reset this site", "重置本站设置"),
		resetAll: t$1("Reset everything", "重置全部设置"),
		cancel: t$1("Cancel", "取消"),
		save: t$1("Save and reload", "保存并刷新"),
		saved: t$1("Settings saved", "设置已保存"),
		confirmClearAll: t$1("Clear the whole download history?", "确定清除全部下载记录？"),
		confirmResetAll: t$1("Reset every setting to the defaults?", "确定将所有设置恢复默认？"),
		copied: t$1("Settings copied to the clipboard (without the download history)", "设置已复制到剪贴板（不含下载记录）"),
		done: t$1("Done", "完成")
	};
	var clone = (value) => JSON.parse(JSON.stringify(value ?? null));
	function prune(layer) {
		const out = {};
		for (const [key, value] of Object.entries(layer)) {
			if (value === void 0 || value === "" || value === null) continue;
			if (typeof value === "object" && !Array.isArray(value)) {
				const inner = prune(value);
				if (Object.keys(inner).length) out[key] = inner;
			} else out[key] = value;
		}
		return out;
	}
	async function showSettings(host) {
		const saved = await host.loadOverrides();
		const draft = {
			global: clone(saved.global),
			sites: clone(saved.sites)
		};
		const profiles = host.profiles;
		let scope = profiles.some((profile) => profile.site.id === host.currentSiteId) ? host.currentSiteId : "";
		const { root, close } = mountDialog("markify-settings");
		const openRules = new Set();
		let openHidden = false;
		let editor;
		const openList = await host.openList();
		const layerOf = (id) => id ? draft.sites[id] ??= {} : draft.global;
		const profileOf = (id) => profiles.find((profile) => profile.site.id === id);
		const inherited = (id, read, fromProfile) => {
			if (id) {
				const global = read(draft.global);
				if (global !== void 0 && global !== "") return String(global);
				return String(fromProfile(profileOf(id)) ?? "");
			}
			const values = [...new Set(profiles.map(fromProfile).filter((value) => value !== void 0).map(String))];
			return values.length === 1 ? values[0] : t$1("each site's default", "各站点默认值");
		};
		const placeholder = (value) => escape(`${L$3.inherit} ${value}`);
		const fallback = (group, key) => inherited(scope, (l) => l[group]?.[key], (p) => p[group]?.[key]);
		function switchRow(group, label, own) {
			const state = fallback(group, "enabled");
			const inheritedName = {
				true: L$3.on,
				false: L$3.off
			}[state] ?? state;
			const option = (value, text) => `<option value="${value}" ${String(own.enabled ?? "") === value ? "selected" : ""}>${escape(text)}</option>`;
			return `<label class="row"><span>${label}</span><select data-field="${group}.enabled" data-type="boolean">${option("", `${L$3.inherit} ${inheritedName}`)}${option("true", L$3.on)}${option("false", L$3.off)}</select></label>`;
		}
		const iconRow = (group, label, own) => `<label class="row"><span>${label}</span><input type="text" data-field="${group}.icon" value="${escape(own.icon)}" placeholder="${placeholder(fallback(group, "icon"))}"></label>`;
		const numberRows = (group, limits, labels, own) => Object.keys(limits).map((key) => `<label class="row"><span>${labels[key]}</span><input type="number" step="1" min="${limits[key].min}" max="${limits[key].max}"
            data-field="${group}.${key}" data-type="number" value="${escape(own[key])}" placeholder="${placeholder(fallback(group, key))}"></label>`).join("");
		function repliesSection(own) {
			return `<section><h3>${L$3.replies}</h3><p class="hint">${L$3.repliesHint}</p>
            ${switchRow("replies", L$3.repliesOn, own)}${iconRow("replies", L$3.repliesIcon, own)}${numberRows("replies", repliesLimits, L$3.repliesNumbers, own)}</section>`;
		}
		const rulesBelow = (id) => id ? mergeHideRules({}, draft.global.hide?.rules) : {};
		function hideSection(own, hidden) {
			const listed = hidden.slice(0, host.hiddenListMax);
			const entry = ({ site, id, title }) => {
				const url = host.threadUrl(site, id);
				const name = escape(title || id);
				return `<li>${url ? `<a href="${escape(url)}" target="_blank" rel="noopener">${name}</a>` : `<span>${name}</span>`}<button data-action="show-again" data-site="${escape(site)}" data-id="${escape(id)}">${L$3.showAgain}</button></li>`;
			};
			return `<section><h3>${L$3.hide}</h3><p class="hint">${L$3.hideHint}</p>
            ${switchRow("hide", L$3.hideOn, own)}${iconRow("hide", L$3.hideIcon, own)}
            <h4>${L$3.rules}</h4><p class="hint">${L$3.rulesHint}${scope ? "" : ` ${L$3.rulesAllSites}`}</p>
            <div data-rules></div>
            <div class="buttons"><button data-action="rule-add">${L$3.ruleAdd}</button></div>
            <details data-list="rules"><summary>${L$3.rulesShare}</summary><div class="buttons"><button data-action="rules-copy">${L$3.rulesCopy}</button></div>
                <textarea data-input="rules" spellcheck="false" aria-label="${escape(L$3.rulesPaste)}" placeholder="${escape(L$3.rulesPasteHint)}"></textarea>
                <div class="buttons"><button data-action="rules-paste">${L$3.rulesPaste}</button></div></details>
            ${numberRows("hide", hideLimits, L$3.hideNumbers, own)}<p class="hint">${L$3.readsHint}</p>
            ${hidden.length ? `<details ${openHidden ? "open" : ""} data-list="hidden"><summary>${L$3.hiddenList(hidden.length)}</summary><ul class="threads">${listed.map(entry).join("")}</ul>
                ${hidden.length > listed.length ? `<p class="hint">${L$3.hiddenMore(hidden.length - listed.length)}</p>` : ""}</details>` : ""}</section>`;
		}
		function checkRules() {
			const problem = editor?.problem();
			if (problem) throw new Error(problem);
			for (const [site, layer] of [["", draft.global], ...Object.entries(draft.sites)]) {
				const rules = layer.hide?.rules ?? {};
				const below = rulesBelow(site);
				for (const [id, rule] of Object.entries(rules)) {
					if (!isRule(rule) || below[id]) continue;
					if (!rule.name && !rule.when) delete rules[id];
					else if (!rule.name || !rule.when) throw new Error(L$3.ruleIncomplete);
				}
			}
		}
		const ownRules = () => Object.values(layerOf(scope).hide?.rules ?? {}).flatMap(({ enabled = true, name, when, pages = [] }) => name && when ? [{
			enabled,
			name,
			when,
			pages
		}] : []);
		async function render() {
			const layer = layerOf(scope);
			const profile = scope ? profileOf(scope) : void 0;
			const history = await host.history();
			const hidden = await host.hidden(scope || void 0);
			const agentOn = scope ? await host.agentEnabled(scope) : false;
			const filenameRows = FILENAMES.map((key) => {
				const label = {
					single: L$3.single,
					batch_item: L$3.batchItem,
					batch: L$3.batch
				}[key];
				const fallback = inherited(scope, (l) => l.filename?.[key], (p) => p.filename[key]);
				const keys = key === "batch" ? "site, type, id, date, tagname" : `title, author, id, date, site${key === "batch_item" ? ", index" : ""}`;
				return `<label class="row"><span>${label}</span><span>
                <input type="text" data-field="filename.${key}" value="${escape(layer.filename?.[key])}" placeholder="${escape(`${L$3.inherit} ${fallback}`)}">
                <div class="hint">${L$3.placeholders}: ${keys.split(", ").map((k) => `{${k}}`).join(" ")}</div>
                <div class="hint">${L$3.preview}: <span class="preview" data-preview="${key}"></span></div></span></label>`;
			}).join("");
			const blocks = profile ? TEMPLATE_BLOCKS.filter((block) => profile[block]?.template) : [];
			const templates = blocks.length ? `<section><details><summary>${L$3.templates}</summary><p class="hint">${L$3.templatesHint}</p>
            ${blocks.map((block) => `<label class="row"><span>${block}</span><textarea data-field="${block}.template" placeholder="${escape(profile[block].template)}">${escape(layer[block]?.template)}</textarea></label>`).join("")}
            </details></section>` : "";
			const fallbackMs = inherited(scope, (l) => l.runtime?.timeout_ms, (p) => p.runtime.timeout_ms);
			const timeoutFallback = /^\d+$/.test(fallbackMs) ? String(Number(fallbackMs) / 1e3) : fallbackMs;
			const replies = !scope || profile?.replies ? repliesSection(layer.replies ?? {}) : "";
			const siteCount = scope ? history.filter((entry) => entry.site === scope).length : void 0;
			root.innerHTML = `<style>${DIALOG_STYLE}</style>
            <div class="overlay" part="overlay"><div class="panel" role="dialog" aria-modal="true" aria-label="${escape(L$3.title)}">
            <header><h2>⚙️ ${L$3.title}</h2>
                <label class="check">${L$3.scope}
                <select data-action="scope">
                    <option value="">${L$3.allSites}</option>
                    ${profiles.map((p) => `<option value="${escape(p.site.id)}" ${p.site.id === scope ? "selected" : ""}>${escape(p.site.name)}${p.site.id === host.currentSiteId ? ` (${L$3.thisSite})` : ""}</option>`).join("")}
                </select></label>
            </header>
            <main>
                ${scope ? `<section><label class="check"><input type="checkbox" data-field="enabled" ${layer.enabled === false ? "" : "checked"}> ${L$3.enabled}</label>
                    <p class="hint">${L$3.enabledHint}</p></section>` : ""}
                <section><h3>${L$3.filenames}</h3>${filenameRows}</section>
                <section><h3>${L$3.network}</h3>
                    <label class="row"><span>${L$3.timeout}</span><input type="number" min="1" max="120" step="1" data-field="runtime.timeout_ms"
                        value="${layer.runtime?.timeout_ms ? layer.runtime.timeout_ms / 1e3 : ""}" placeholder="${escape(`${L$3.inherit} ${timeoutFallback}`)}"></label>
                </section>
                ${hideSection(layer.hide ?? {}, hidden)}
                ${replies}
                ${scope ? `<section><h3>${L$3.agent}</h3><p class="hint" data-status="agent">${agentOn ? L$3.agentOn : L$3.agentOff}</p>
                    <div class="buttons"><button data-action="agent-copy">${L$3.agentCopy}</button>${agentOn ? `<button class="danger" data-action="agent-revoke">${L$3.agentRevoke}</button>` : ""}</div></section>` : ""}
                <section><h3>${L$3.history}</h3><p class="hint" data-status="history">${L$3.historyCount(history.length, siteCount)}</p>
                    <div class="buttons">${scope ? `<button data-action="clear-site">${L$3.clearSite}</button>` : ""}
                    <button class="danger" data-action="clear-all">${L$3.clearAll}</button><button data-action="reset-button">${L$3.resetButton}</button><button class="primary" data-action="open-history">${L$3.manageHistory}</button></div></section>
                ${templates}
                <section><h3>${L$3.config}</h3><p class="hint">${L$3.configHint}</p>
                    <div class="buttons"><button data-action="export">${L$3.export}</button>
                    ${scope ? `<button data-action="reset-site">${L$3.resetSite}</button>` : ""}<button class="danger" data-action="reset-all">${L$3.resetAll}</button></div>
                    <textarea data-input="import" placeholder="${escape(L$3.importHint)}"></textarea>
                    <div class="buttons"><button data-action="import">${L$3.import}</button><button data-action="open-history">${L$3.historyBackup}</button></div>
                </section>
            </main>
            <footer><span class="error" role="alert"></span><button data-action="cancel">${L$3.cancel}</button><button class="primary" data-action="save">${L$3.save}</button></footer>
            </div></div>`;
			editor = new RuleEditor({
				container: root.querySelector("[data-rules]"),
				inherited: rulesBelow(scope),
				own: { ...layer.hide?.rules },
				list: !scope || scope === host.currentSiteId ? openList : void 0,
				open: openRules
			});
			updatePreviews();
		}
		function collect() {
			const layer = layerOf(scope);
			for (const input of Array.from(root.querySelectorAll("[data-field]"))) {
				const [group, key] = input.dataset.field.split(".");
				let value = input instanceof HTMLInputElement && input.type === "checkbox" ? input.checked ? void 0 : false : input.value.trim();
				if (value !== "" && input.dataset.type === "number") value = Number(value);
				if (value !== "" && input.dataset.type === "boolean") value = value === "true";
				if (group === "runtime" && value !== "") value = Math.round(Number(value) * 1e3);
				if (key) layer[group] = {
					...layer[group] ?? {},
					[key]: value
				};
				else layer[group] = value;
			}
			layer.hide = {
				...layer.hide,
				rules: editor.collect()
			};
			openHidden = root.querySelector("[data-list=\"hidden\"]")?.open ?? false;
			const pruned = prune(layer);
			if (scope) {
				if (Object.keys(pruned).length) draft.sites[scope] = pruned;
				else delete draft.sites[scope];
			} else draft.global = pruned;
		}
		function updatePreviews() {
			const site = scope || profiles[0]?.site.id || "site";
			for (const key of FILENAMES) {
				const input = root.querySelector(`[data-field="filename.${key}"]`);
				const target = root.querySelector(`[data-preview="${key}"]`);
				if (!input || !target) continue;
				const template = input.value.trim() || (scope ? draft.global.filename?.[key] || profileOf(scope).filename[key] : profileOf(site)?.filename[key] ?? "{title}");
				try {
					target.textContent = applyFilenameTemplate(template, {
						...SAMPLE,
						site
					}) + (key === "batch" ? ".zip" : ".md");
				} catch (error) {
					target.textContent = error instanceof Error ? error.message : String(error);
				}
			}
		}
		const fail = (error) => {
			const box = root.querySelector("footer .error");
			if (box) box.textContent = error instanceof Error ? error.message : String(error);
		};
		const overrides = () => ({
			schema_version: 1,
			global: prune(draft.global),
			sites: Object.fromEntries(Object.entries(draft.sites).map(([id, layer]) => [id, prune(layer)]).filter(([, layer]) => Object.keys(layer).length))
		});
		async function act(action, target) {
			switch (action) {
				case "cancel":
					close();
					return;
				case "save":
					collect();
					checkRules();
					await host.saveOverrides(overrides());
					host.notify(L$3.saved);
					close();
					host.reload();
					return;
				case "rule-add": {
					collect();
					const id = newRuleId();
					const layer = layerOf(scope);
					layer.hide = {
						...layer.hide,
						rules: {
							...layer.hide?.rules,
							[id]: {
								name: "",
								when: "",
								pages: []
							}
						}
					};
					openRules.add(id);
					await render();
					editor.focus(id);
					return;
				}
				case "rules-copy": {
					collect();
					checkRules();
					const rules = ownRules();
					if (rules.length) await host.copy(formatRuleList(rules));
					host.notify(L$3.rulesCopied(rules.length));
					return;
				}
				case "rules-paste": {
					const added = parseRuleList(root.querySelector("[data-input=\"rules\"]").value);
					collect();
					const layer = layerOf(scope);
					const rules = { ...layer.hide?.rules };
					for (const rule of added) rules[Object.keys(rules).find((id) => rules[id].name === rule.name) ?? newRuleId()] = rule;
					layer.hide = {
						...layer.hide,
						rules
					};
					await render();
					host.notify(L$3.rulesPasted(added.length));
					return;
				}
				case "show-again": {
					const { site, id } = target.dataset;
					const thread = (await host.hidden(site)).find((entry) => entry.id === id);
					if (thread) await host.showAgain(thread);
					break;
				}
				case "agent-copy":
					await host.agentCopyToken(scope);
					break;
				case "agent-revoke":
					await host.agentRevoke(scope);
					break;
				case "clear-site":
					await host.clearHistory(scope);
					break;
				case "clear-all":
					if (!confirm(L$3.confirmClearAll)) return;
					await host.clearHistory();
					break;
				case "reset-button":
					await host.resetButtonPosition();
					host.notify(L$3.done);
					return;
				case "open-history":
					close();
					host.openHistory();
					return;
				case "export":
					collect();
					checkRules();
					await host.copy(await host.exportSettings(overrides()));
					host.notify(L$3.copied);
					return;
				case "import": {
					const text = root.querySelector("[data-input=\"import\"]").value;
					const parsed = JSON.parse(text);
					if (isHistoryBackup(parsed)) throw new Error(L$3.notSettings);
					await host.importSettings(parsed);
					host.notify(L$3.saved);
					close();
					host.reload();
					return;
				}
				case "reset-site":
					await host.saveOverrides({
						...saved,
						sites: Object.fromEntries(Object.entries(saved.sites).filter(([id]) => id !== scope))
					});
					host.notify(L$3.saved);
					close();
					host.reload();
					return;
				case "reset-all":
					if (!confirm(L$3.confirmResetAll)) return;
					await host.saveOverrides({
						schema_version: 1,
						global: {},
						sites: {}
					});
					host.notify(L$3.saved);
					close();
					host.reload();
					return;
				default: return;
			}
			collect();
			await render();
		}
		root.addEventListener("click", (event) => {
			if (!event.isTrusted) return;
			const target = event.target;
			if (target.classList.contains("overlay")) {
				close();
				return;
			}
			const pressed = target.closest("[data-action]");
			const action = pressed?.dataset.action;
			if (!action || action === "scope") return;
			fail("");
			act(action, pressed).catch(fail);
		});
		root.addEventListener("change", (event) => {
			const target = event.target;
			if (target.dataset.action !== "scope") return;
			collect();
			scope = target.value;
			render().catch(fail);
		});
		root.addEventListener("input", () => updatePreviews());
		await render();
	}
	var L$2 = {
		title: t$1("Download history", "下载记录"),
		site: t$1("Site", "站点"),
		all: t$1("All sites", "所有站点"),
		show: t$1("Show", "显示"),
		every: t$1("All", "全部"),
		changed: t$1("Updated since download", "下载后有更新"),
		unchecked: t$1("Not checked", "未检查"),
		summary: (total, changed, unchecked) => t$1(`${total} threads · ${changed} updated · ${unchecked} not checked`, `共 ${total} 条 · ${changed} 条有更新 · ${unchecked} 条未检查`),
		check: t$1("Check for updates", "检查更新"),
		stop: t$1("Stop", "停止"),
		checking: (done, total) => t$1(`Checking ${done}/${total}…`, `检查中 ${done}/${total}…`),
		checkHere: (name) => t$1(`Open ${name} to check or re-download its threads.`, `打开 ${name} 的页面才能检查或重新下载它的帖子。`),
		upToDate: t$1("Up to date", "最新"),
		updated: (replies) => replies ? t$1(`Updated · +${replies} replies`, `有更新 · +${replies} 条回复`) : t$1("Updated", "有更新"),
		failed: t$1("Check failed", "检查失败"),
		redownload: t$1("Download again", "重新下载"),
		remove: t$1("Remove", "删除"),
		empty: t$1("Nothing here yet.", "还没有记录。"),
		close: t$1("Close", "关闭"),
		downloaded: t$1("Downloaded", "下载于"),
		checkedAt: t$1("checked", "检查于"),
		backup: t$1("Backup", "备份"),
		backupHint: t$1("The download history is not part of the settings backup. Export it to a file to move it to another browser or computer; importing adds to the history here and never deletes.", "下载记录不在“设置”的配置备份里。导出成文件，就能搬到别的浏览器或电脑；导入只会合并进现有记录，不会删除。"),
		exportFile: t$1("Export history (file)", "导出下载记录（文件）"),
		importFile: t$1("Import history…", "导入下载记录…"),
		exported: (count) => t$1(`Exported ${count} threads`, `已导出 ${count} 条`),
		imported: (r) => t$1(`Imported: ${r.added} new, ${r.updated} updated, ${r.unchanged} already here${r.skipped ? `, ${r.skipped} invalid skipped` : ""}`, `已导入：新增 ${r.added} 条，更新 ${r.updated} 条，${r.unchanged} 条已存在${r.skipped ? `，跳过 ${r.skipped} 条无效记录` : ""}`)
	};
	var when = (iso) => iso ? new Date(iso).toLocaleString(void 0, {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit"
	}) : "";
	var EXTRA_STYLE = `
.panel { width: min(860px, calc(100vw - 32px)); }
.toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px 0; }
.toolbar select { width: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
td { padding: 8px 6px; border-top: 1px solid #27272a; vertical-align: top; }
td.title a { color: #e4e4e7; text-decoration: none; }
td.title a:hover { text-decoration: underline; }
td.title .meta { color: #a1a1aa; font-size: 12px; margin-top: 2px; }
td.actions { white-space: nowrap; text-align: right; }
td.actions button { padding: 4px 10px; font-size: 12px; }
.chip { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12px; white-space: nowrap; }
.chip.changed { background: #451a03; color: #fdba74; }
.chip.fresh { background: #052e16; color: #86efac; }
.chip.unknown { background: #27272a; color: #a1a1aa; }
.chip.failed { background: #450a0a; color: #fca5a5; }
.backup { margin-top: 16px; border-top: 1px solid #27272a; padding-top: 4px; }
`;
	async function showHistory(host) {
		const { root, close: unmount } = mountDialog("markify-history", () => close());
		let site = host.profiles.some((profile) => profile.site.id === host.currentSiteId) ? host.currentSiteId : "";
		let filter = "all";
		let records = [];
		const failures = new Map();
		let checking;
		let lastBackup = "";
		const close = () => {
			checking?.abort();
			unmount();
		};
		const nameOf = (id) => host.profiles.find((profile) => profile.site.id === id)?.site.name ?? id;
		const key = (record) => `${record.site}:${record.id}`;
		const visible = () => records.filter((record) => !site || record.site === site).filter((record) => filter === "all" || (filter === "changed" ? updateStatus(record).changed : !updateStatus(record).checked)).sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));
		function chip(record) {
			if (failures.has(key(record))) return `<span class="chip failed" title="${escape(failures.get(key(record)))}">${L$2.failed}</span>`;
			const status = updateStatus(record);
			if (!status.checked) return `<span class="chip unknown">${L$2.unchecked}</span>`;
			return status.changed ? `<span class="chip changed">${L$2.updated(status.newReplies)}</span>` : `<span class="chip fresh">${L$2.upToDate}</span>`;
		}
		function row(record) {
			const url = host.sourceUrl(record.site, record.id);
			const here = record.site === host.currentSiteId;
			return `<tr data-key="${escape(key(record))}">
            <td class="title">${url ? `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(record.title)}</a>` : escape(record.title)}
                <div class="meta">${site ? "" : `${escape(nameOf(record.site))} · `}${L$2.downloaded} ${escape(when(record.downloadedAt))}${record.check ? ` · ${L$2.checkedAt} ${escape(when(record.check.at))}` : ""}</div></td>
            <td>${chip(record)}</td>
            <td class="actions">${here ? `<button data-action="redownload">${L$2.redownload}</button> ` : ""}<button data-action="remove">${L$2.remove}</button></td>
        </tr>`;
		}
		async function render() {
			records = await host.history();
			const ofSite = records.filter((record) => !site || record.site === site);
			const changed = ofSite.filter((record) => updateStatus(record).changed).length;
			const unchecked = ofSite.filter((record) => !updateStatus(record).checked).length;
			const list = visible();
			const canCheck = !!site && site === host.currentSiteId;
			root.innerHTML = `<style>${DIALOG_STYLE}${EXTRA_STYLE}</style>
            <div class="overlay"><div class="panel" role="dialog" aria-modal="true" aria-label="${escape(L$2.title)}">
            <header><h2>📜 ${L$2.title}</h2></header>
            <main>
                <div class="toolbar">
                    <label class="check">${L$2.site}<select data-action="site"><option value="">${L$2.all}</option>
                        ${host.profiles.map((p) => `<option value="${escape(p.site.id)}" ${p.site.id === site ? "selected" : ""}>${escape(p.site.name)}</option>`).join("")}</select></label>
                    <label class="check">${L$2.show}<select data-action="filter">
                        <option value="all" ${filter === "all" ? "selected" : ""}>${L$2.every}</option>
                        <option value="changed" ${filter === "changed" ? "selected" : ""}>${L$2.changed}</option>
                        <option value="unchecked" ${filter === "unchecked" ? "selected" : ""}>${L$2.unchecked}</option></select></label>
                    ${canCheck ? `<button class="primary" data-action="check">${L$2.check}</button>` : ""}
                </div>
                <p class="hint" data-status="summary">${L$2.summary(ofSite.length, changed, unchecked)}</p>
                ${site && !canCheck ? `<p class="hint">${escape(L$2.checkHere(nameOf(site)))}</p>` : ""}
                ${list.length ? `<table><tbody>${list.map(row).join("")}</tbody></table>` : `<p class="hint">${L$2.empty}</p>`}
                <section class="backup"><h3>${L$2.backup}</h3><p class="hint">${L$2.backupHint}</p>
                    <div class="buttons"><button data-action="export-file">${L$2.exportFile}</button><button data-action="import-file">${L$2.importFile}</button>
                    <input type="file" accept=".json,application/json" data-input="import-file" hidden></div>
                    <p class="hint" role="status" data-status="backup">${escape(lastBackup)}</p></section>
            </main>
            <footer><span class="error" role="alert"></span><button data-action="close">${L$2.close}</button></footer>
            </div></div>`;
		}
		const setStatus = (text) => {
			const status = root.querySelector("[data-status=\"summary\"]");
			if (status) status.textContent = text;
		};
		async function checkAll() {
			const controller = new AbortController();
			checking = controller;
			const button = root.querySelector("[data-action=\"check\"]");
			if (button) {
				button.textContent = L$2.stop;
				button.dataset.action = "stop";
			}
			const queue = visible().sort((a, b) => (a.check?.at ?? "").localeCompare(b.check?.at ?? ""));
			try {
				for (const [index, record] of queue.entries()) {
					if (controller.signal.aborted) break;
					setStatus(L$2.checking(index + 1, queue.length));
					try {
						await host.recordCheck(record.site, record.id, await host.check(record.site, record.id));
						failures.delete(key(record));
					} catch (error) {
						failures.set(key(record), error instanceof Error ? error.message : String(error));
					}
					if (index < queue.length - 1) await host.delay(controller.signal).catch(() => void 0);
				}
			} finally {
				if (checking === controller) checking = void 0;
			}
			if (!controller.signal.aborted) await render();
		}
		async function act(action, target) {
			const record = records.find((entry) => key(entry) === target.closest("tr")?.dataset.key);
			switch (action) {
				case "close":
					close();
					return;
				case "check":
					await checkAll();
					return;
				case "stop":
					checking?.abort();
					checking = void 0;
					await render();
					return;
				case "redownload":
					if (record) {
						await host.redownload(record);
						failures.delete(key(record));
					}
					break;
				case "remove":
					if (record) await host.remove(record.site, record.id);
					break;
				case "export-file":
					backupStatus(L$2.exported(await host.exportHistory()));
					return;
				case "import-file":
					root.querySelector("[data-input=\"import-file\"]").click();
					return;
				default: return;
			}
			await render();
		}
		const backupStatus = (text) => {
			lastBackup = text;
			const status = root.querySelector("[data-status=\"backup\"]");
			if (status) status.textContent = text;
		};
		async function importFile(input) {
			const file = input.files?.[0];
			input.value = "";
			if (!file) return;
			const result = await host.importHistory(await file.text());
			await render();
			backupStatus(L$2.imported(result));
			host.notify(L$2.imported(result));
		}
		const fail = (error) => {
			const box = root.querySelector(".error");
			if (box) box.textContent = error instanceof Error ? error.message : String(error);
		};
		root.addEventListener("click", (event) => {
			if (!event.isTrusted) return;
			const target = event.target;
			if (target.classList.contains("overlay")) {
				close();
				return;
			}
			const action = target.closest("button[data-action]")?.dataset.action;
			if (action) act(action, target).catch(fail);
		});
		root.addEventListener("change", (event) => {
			const target = event.target;
			if (target.dataset.input === "import-file") {
				importFile(target).catch(fail);
				return;
			}
			if (target.dataset.action === "site") site = target.value;
			else if (target.dataset.action === "filter") filter = target.value;
			else return;
			checking?.abort();
			render().catch(fail);
		});
		await render();
	}
	init_config();
	var theme = { "colors": {
		"primary": "#7c3aed",
		"primary_hover": "#6d28d9",
		"primary_active": "#5b21b6",
		"secondary": "#059669",
		"secondary_hover": "#047857",
		"secondary_active": "#065f46",
		"success": "#22c55e",
		"error": "#ef4444",
		"warning": "#f59e0b",
		"info": "#3b82f6",
		"background": "#1a1a1a",
		"surface": "#2a2a2a",
		"text_primary": "#e5e7eb",
		"text_secondary": "#a78bfa",
		"text_muted": "#cdd6f4",
		"overlay_alpha": .7,
		"shadow_alpha": .4,
		"shadow_alpha_hover": .5
	} };
	var notifications = {
		"messages": {
			"clipboard_success": "Copied to clipboard!",
			"download_success": "Downloaded as {filename}",
			"history_cleared": "Download history cleared",
			"settings_reset": "Settings reset to defaults",
			"settings_saved": "Settings saved successfully!",
			"stats_reset": "Stats reset successfully",
			"export_gaps": "Not included: {gaps}",
			"api_fetching": "Fetching forum content via API...",
			"downloading": "Downloading {current}/{total}...",
			"processing": "Processing {item}...",
			"conversion_failed": "Failed to convert page: {reason}",
			"download_failed": "Failed to create ZIP: {error}",
			"no_files": "No files were successfully downloaded",
			"thread_hidden": "Hidden on lists: {title}",
			"thread_shown": "Shown on lists again: {title}",
			"not_a_thread": "Open a thread first, or use {icon} on its row in a list.",
			"watch_on": "Watch is on for {site}. Keep a tab of it open; it looks every {minutes} minutes.",
			"watch_off": "Watch is off for {site}.",
			"watch_saved": "Watch saved {count} threads from {site}: {titles}",
			"watch_stopped": "Watch stopped on {site}: {reason}. Turn it on again from the menu when the site works normally.",
			"batch_complete": "Successfully downloaded all {total} items!",
			"batch_partial": "Downloaded {success}/{total} items. {failed} failed.",
			"stats_summary": "Downloaded: {total} total\n{single} single | {batch} batch\nHistory: {tracked} tracked",
			"clear_history_confirm": "Clear all download history? This cannot be undone."
		},
		"timeouts": {
			"long": 5e3,
			"medium": 3e3,
			"short": 2e3
		},
		"delays": {
			"cleanup": 100,
			"dom_stabilize": 1e3,
			"batch_item": {
				"min_ms": 1e3,
				"max_ms": 3e3,
				"jitter": .25
			},
			"update_check": {
				"min_ms": 1500,
				"max_ms": 3e3,
				"jitter": .25
			},
			"api_page": {
				"min_ms": 500,
				"max_ms": 1500,
				"jitter": .2
			}
		},
		"http": { "user_agent": "{name}/{version} (+{repository})" }
	};
	var ui = {
		"ui": {
			"button_color": "#7c3aed",
			"button_hover_color": "#6d28d9",
			"button_offset_x": 20,
			"button_offset_y": 20,
			"button_position": "bottom-right",
			"button_text": "📥 Markify",
			"buttons": {
				"copy_color": "#059669",
				"copy_hover_color": "#047857",
				"copy_text": "📋 Copy",
				"download_color": "#7c3aed",
				"download_hover_color": "#6d28d9",
				"download_text": "📥 Download",
				"gap": "10px"
			},
			"indicators": {
				"downloaded_color": "#22c55e",
				"downloaded_icon": "✓ ",
				"downloaded_tooltip": "Already downloaded",
				"font_size": "16px",
				"font_size_title": "1.2em"
			},
			"replies": {
				"width": "340px",
				"open_delay_ms": 120,
				"close_delay_ms": 250
			},
			"hidden": { "list_max": 200 },
			"position": {
				"default_right": "20px",
				"default_top": "25%",
				"z_index": 1e4
			},
			"style": {
				"border_radius": "8px",
				"font_family": "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif",
				"font_size": "14px",
				"font_weight": "600",
				"padding": "12px 20px"
			},
			"shadows": {
				"button_default": "0 4px 12px rgba(124, 58, 237, 0.4)",
				"button_hover": "0 6px 16px rgba(124, 58, 237, 0.5)",
				"copy_default": "0 4px 12px rgba(5, 150, 105, 0.4)",
				"copy_hover": "0 6px 16px rgba(5, 150, 105, 0.5)"
			},
			"animations": {
				"hover_transform": "translateY(-2px)",
				"transition": "all 0.2s ease"
			}
		},
		"filename": {
			"single": "[{id}] {title}",
			"batch": "[{date}] [{site}] [{type}] [{id}] {tagname}"
		},
		"conversion": {
			"code_block_style": "fenced",
			"em_delimiter": "*",
			"heading_style": "atx",
			"link_style": "inlined",
			"strong_delimiter": "**",
			"remove_elements": { "tags": [
				"aside",
				"footer",
				"header",
				"iframe",
				"nav",
				"script",
				"style"
			] },
			"content_selectors": { "selectors": [
				"#content",
				".article-content",
				".content",
				".entry-content",
				".post-content",
				"[role='main']",
				"article",
				"main"
			] }
		},
		"frontmatter": {
			"default_tags": ["web-clip"],
			"include_author": true,
			"include_date": true,
			"include_downloaded": true,
			"include_tags": true,
			"include_title": true,
			"include_url": true
		}
	};
	var pkg = { package: {
		"author": "isandrel",
		"description": "Convert web pages to Obsidian-formatted Markdown with YAML frontmatter",
		"name": "Markify",
		"repository": "https://github.com/isandrel/Markify",
		"version": "0.0.8",
		"strings": {
			"app_title": "Markify",
			"app_title_batch": "Markify Batch Download",
			"app_title_error": "Markify Batch Download Error",
			"app_title_stats": "Markify Stats"
		},
		"menu": {
			"clear_history": "🗑️ Clear History",
			"hide_thread": "🙈 Hide this thread on lists, or show it again",
			"history": "📜 Download History",
			"reset_stats": "🔄 Reset Stats",
			"settings": "⚙️ Settings",
			"stats": "📊 View Stats",
			"watch_off": "👁️ Watch: stop saving threads by itself (this site)",
			"watch_on": "👁️ Watch: save threads that may be moved or removed (this site)"
		}
	} };
	var templates = {
		"document": {
			"enabled": true,
			"template": "{frontmatter}\n\n{content}\n"
		},
		"frontmatter": {
			"enabled": true,
			"fields": [
				"author",
				"date",
				"description",
				"downloaded",
				"source",
				"tags",
				"title"
			]
		},
		"content": { "separator": "\n\n---\n\n" },
		"comment": {
			"enabled": true,
			"template": "## Comment {index} - {author}\n**Posted:** {date}\n\n{content}\n"
		},
		"snapshot": {
			"removed": "No longer on the site ({date}); kept from the saved copy.",
			"earlier": "Earlier version, saved {date}"
		},
		"filename": {
			"single": "[{id}] {title}",
			"batch_item": "{index} - [{id}] {title}",
			"batch": "[{date}] [{site}] [{type}] [{id}] {tagname}"
		}
	};
	var compiledConfig = {
		"adapters": {
			"1point3acres": {
				"schema_version": 1,
				"engine": "forum-json",
				"transport": "gm",
				"enabled": true,
				"site": {
					"id": "1point3acres",
					"name": "1Point3Acres",
					"base_url": "https://www.1point3acres.com",
					"origins": ["https://www.1point3acres.com", "https://instant.1point3acres.com"],
					"aliases": ["1point3acres"]
				},
				"activation": {
					"matches": [
						"https://www.1point3acres.com/home/*",
						"https://www.1point3acres.com/bbs/thread-*",
						"https://instant.1point3acres.com/thread/*"
					],
					"connect": ["api.1point3acres.com", "trpc.1point3acres.com"]
				},
				"routes": [
					{
						"name": "discover",
						"kind": "listing",
						"pattern": "^/home/discover/([^/]+)/?$",
						"id_group": 1,
						"origins": ["https://www.1point3acres.com"],
						"query_keys": [
							"page",
							"sort",
							"order",
							"tab",
							"type"
						]
					},
					{
						"name": "forum",
						"kind": "listing",
						"pattern": "^/home/forum/([^/]+)/?$",
						"id_group": 1,
						"origins": ["https://www.1point3acres.com"],
						"query_keys": [
							"page",
							"sort",
							"order",
							"tab",
							"type"
						]
					},
					{
						"name": "tag",
						"kind": "listing",
						"pattern": "^/home/tag/([^/]+)/?$",
						"id_group": 1,
						"origins": ["https://www.1point3acres.com"],
						"query_keys": [
							"page",
							"sort",
							"order",
							"tab",
							"type"
						]
					},
					{
						"name": "favorite",
						"kind": "listing",
						"pattern": "^/home/favorite/?$",
						"origins": ["https://www.1point3acres.com"],
						"query_keys": ["page"]
					},
					{
						"name": "thread",
						"kind": "thread",
						"pattern": "^/home/thread/(\\d+)/?$",
						"id_group": 1,
						"origins": ["https://www.1point3acres.com"]
					},
					{
						"name": "pins",
						"kind": "thread",
						"pattern": "^/home/pins/(\\d+)/?$",
						"id_group": 1,
						"origins": ["https://www.1point3acres.com"]
					},
					{
						"name": "bbs-thread",
						"kind": "thread",
						"pattern": "^/bbs/thread-(\\d+)-\\d+-\\d+\\.html$",
						"id_group": 1,
						"origins": ["https://www.1point3acres.com"]
					},
					{
						"name": "instant-thread",
						"kind": "thread",
						"pattern": "^/thread/(\\d+)/?$",
						"id_group": 1,
						"origins": ["https://instant.1point3acres.com"]
					},
					{
						"name": "home",
						"kind": "entry",
						"pattern": "^/home/?$",
						"origins": ["https://www.1point3acres.com"]
					}
				],
				"batch": {
					"layouts": [
						{
							"name": "board-rows",
							"route_names": [
								"discover",
								"forum",
								"tag"
							],
							"root_selector": "main main",
							"row_selector": "div.relative.border-b:has(h3[title])",
							"link_selector": "a[href*=\"/home/thread/\"]:has(h3), a[href*=\"/home/pins/\"]:has(h3)",
							"title_selector": "h3",
							"title_attribute": "title",
							"exclude_selectors": ["aside", "[data-ad]"],
							"fields": {}
						},
						{
							"name": "favorites",
							"route_names": ["favorite"],
							"root_selector": "[role=\"tabpanel\"][data-state=\"active\"]",
							"row_selector": "a[href*=\"/home/thread/\"]:has(time)",
							"link_selector": "a[href*=\"/home/thread/\"]",
							"title_selector": "div:has(+ div > time)",
							"exclude_selectors": ["aside"],
							"fields": {}
						},
						{
							"name": "forum-thread-items",
							"route_names": [
								"discover",
								"forum",
								"tag"
							],
							"root_selector": "main",
							"row_selector": "[data-sentry-component=\"ForumThreadItem\"]",
							"link_selector": "a[href*=\"/home/thread/\"]:has(h3), a[href*=\"/home/pins/\"]:has(h3)",
							"title_selector": "h3",
							"title_attribute": "title",
							"exclude_selectors": ["aside", "[data-ad]"],
							"fields": {}
						},
						{
							"name": "legacy-home-thread-items",
							"route_names": ["forum", "tag"],
							"root_selector": "main",
							"row_selector": "[data-sentry-component=\"HomeThreadItem\"]",
							"link_selector": "a[href*=\"/home/pins/\"]",
							"title_selector": "h3",
							"exclude_selectors": ["aside", "[data-ad]"],
							"fields": {}
						}
					],
					"label_selector": "main h1"
				},
				"runtime": {
					"poll_ms": 500,
					"debounce_ms": 100,
					"timeout_ms": 3e4,
					"batch_min_ms": 3e3,
					"batch_max_ms": 6e3
				},
				"replies": {
					"enabled": true,
					"icon": "💬",
					"max_shown": 3,
					"refresh_minutes": 10,
					"retry_minutes": 120,
					"max_pages": 5,
					"excerpt_length": 300,
					"account_endpoint": "https://trpc.1point3acres.com/trpc/user.me",
					"account_field": "result.data.json.uid",
					"list_endpoint": "https://trpc.1point3acres.com/trpc/threadList.getUserPosts?input=%7B%22json%22%3A%7B%22uid%22%3A{account}%2C%22cursor%22%3A{cursor}%7D%7D",
					"items": "result.data.json.data",
					"next_cursor": "result.data.json.cursor",
					"first_cursor": "0",
					"fields": {
						"thread_id": "tid",
						"id": "pid",
						"text": "message_bbcode",
						"date": "dateline"
					},
					"text_format": "bbcode",
					"reply_url": "{base_url}/home/post/{id}",
					"page_size": 20
				},
				"hide": {
					"enabled": true,
					"icon": "🙈",
					"max_reads": 30,
					"retry_minutes": 120,
					"rules": {},
					"post": {
						"endpoint": "https://api.1point3acres.com/api/v3/home-threads/{thread_id}",
						"text": "thread.message_bbcode",
						"text_format": "bbcode",
						"keep_length": 4e3,
						"keep_days": 30,
						"delay": {
							"min_ms": 1500,
							"max_ms": 3e3
						}
					}
				},
				"api": {
					"thread_endpoint": "https://api.1point3acres.com/api/v3/home-threads/{thread_id}",
					"posts_endpoint": "https://api.1point3acres.com/api/threads/{thread_id}/nested-posts?ps={page_size}&order={order}&pg={page}",
					"nested_endpoint": "https://api.1point3acres.com/api/posts/{post_id}/nested-posts?ps={page_size}&pg={page}",
					"options_endpoint": "https://api.1point3acres.com/api/threads/{thread_id}/options",
					"bbcode_tags": [
						"*",
						"align",
						"attach",
						"attachimg",
						"audio",
						"b",
						"backcolor",
						"br",
						"center",
						"code",
						"color",
						"email",
						"flash",
						"float",
						"font",
						"free",
						"h1",
						"h2",
						"h3",
						"h4",
						"hide",
						"hr",
						"i",
						"img",
						"indent",
						"li",
						"list",
						"media",
						"ol",
						"p",
						"password",
						"quote",
						"s",
						"size",
						"strike",
						"sub",
						"sup",
						"table",
						"tbody",
						"td",
						"th",
						"tr",
						"u",
						"ul",
						"url"
					],
					"hidden_pattern": "^.*本帖(?:隐藏)?内容需要积分高于 \\d+ 才可浏览.*$",
					"max_pages": 100,
					"page_size": 20,
					"page_delay": {
						"min_ms": 800,
						"max_ms": 1500,
						"jitter": 0
					},
					"order": "time_asc",
					"content_format": "bbcode",
					"id_extraction": { "patterns": [
						"thread-(\\d+)",
						"/pins/(\\d+)",
						"/thread/(\\d+)"
					] },
					"response": {
						"success_field": "errno",
						"success_value": 0,
						"data_field": "thread",
						"posts_field": "posts",
						"message_field": "msg"
					},
					"fields": {
						"title": "subject",
						"author": "author",
						"content": "message_bbcode",
						"posted_at": "dateline",
						"updated_at": "lastpost",
						"views": "views",
						"replies": "replies",
						"favorites": "favtimes",
						"attachments": "attachment_list",
						"ratings": "rates",
						"has_options": "sortid",
						"options": "options",
						"extra": {
							"board": "forum_name.name",
							"section": "forum_name.section.name",
							"topics": "tags.displayname",
							"upvotes": "votes.upvote",
							"downvotes": "votes.downvote",
							"rating_points": "rate",
							"rating_people": "ratetimes",
							"digest": "digest"
						},
						"unsupported": {
							"poll": "poll_info",
							"video": "videos"
						},
						"rating": {
							"author": "username",
							"score": "score",
							"reason": "reason"
						},
						"option": {
							"id": "optionid",
							"value": "value"
						},
						"post_extra": {
							"赞": "votes.upvote",
							"踩": "votes.downvote",
							"大米": "rate"
						},
						"post": {
							"id": "pid",
							"author": "author",
							"content": "message_bbcode",
							"posted_at": "dateline",
							"children": "replies.data",
							"children_count": "replies.count",
							"attachments": "attachment_list",
							"reply_to": "quote_author.author",
							"reply_to_id": "quote_pid"
						},
						"attachment": {
							"id": "aid",
							"url": "url",
							"name": "filename",
							"image": "isimage"
						}
					}
				},
				"metadata": {
					"tags": ["1point3acres", "forum"],
					"source_url": "https://www.1point3acres.com/bbs/thread-{thread_id}-1-1.html"
				},
				"http": { "challenge_markers": [
					"请稍候",
					"Just a moment",
					"cf-challenge",
					"人机验证"
				] },
				"delimiter": "---",
				"frontmatter": { "template": "---\ntitle: \"{title}\"\nauthor: {author}\nposted_at: {posted_at}\nupdated_at: {updated_at}\ndownloaded_at: {downloaded_at}\nsource: {url}\nviews: {views}\nreplies: {replies}\nfavorites: {favorites}\ntags:\n  - 1point3acres\n  - forum\n---\n" },
				"document": { "template": "{frontmatter}\n# {title}\n\n**Author:** {author} | **Date:** {date}\n\n---\n\n{content}\n\n---\n\n**Views:** {views} | **Replies:** {replies} | **Favorites:** {favorites}\n\n{comments}" },
				"comment": { "template": "<!-- post:{id} -->\n**{author}** - *{date}*{stats}\n\n{content}\n\n{nested}{delimiter}\n" },
				"comments_header": { "template": "\n{delimiter}\n\n## Comments ({count})\n" },
				"reply": { "template": "> <!-- post:{id} -->\n> **{author}**{reply_to} - *{date}*{stats}\n>\n{content}\n" },
				"replies_gap": { "template": "> *{missing} more replies are not included ({reason}).*\n" },
				"not_included": { "template": "*Not included: {part} ({reason}).*" },
				"reply_to": { "template": " 回复 @{author}" },
				"option": {
					"template": "- **{label}**：{value}",
					"locked": "需在网站上解锁"
				},
				"rating": { "template": "*评分 {author} +{score} {content}*  " },
				"options": [
					{
						"id": "3086",
						"label": "找工年度",
						"values": {
							"1": "2011",
							"2": "2012",
							"3": "2013",
							"4": "2014",
							"5": "2015",
							"6": "2016",
							"7": "2017",
							"8": "2018",
							"9": "2019",
							"10": "2020",
							"11": "2021",
							"12": "2022",
							"13": "2023",
							"14": "2024",
							"15": "2025",
							"16": "2026",
							"17": "2027",
							"18": "2028",
							"19": "2029"
						}
					},
					{
						"id": "3087",
						"label": "找工季节",
						"values": {
							"1": "1-3月",
							"2": "4-6月",
							"3": "7-9月",
							"4": "10-12月"
						}
					},
					{
						"id": "3088",
						"label": "工作职位类别",
						"values": {
							"1": "码农类General",
							"2": "电路/电子/半导体类",
							"3": "统计类",
							"4": "金工类",
							"5": "Other 其他",
							"6": "工程类",
							"7": "分析|数据科学类",
							"8": "PM类",
							"9": "Design",
							"10": "MobileEng",
							"11": "FrontEndEng",
							"12": "MachineLearningEng",
							"13": "DataEng",
							"21": "管理岗位"
						}
					},
					{
						"id": "3089",
						"label": "面试类别",
						"values": {
							"1": "HR筛选",
							"2": "技术电面",
							"3": "Onsite",
							"4": "校园招聘会",
							"5": "在线笔试",
							"6": "其他",
							"7": "视频面试"
						}
					},
					{
						"id": "3090",
						"label": "工作类别",
						"values": {
							"1": "全职",
							"2": "实习",
							"3": "合同工",
							"4": "其他"
						}
					},
					{
						"id": "3048",
						"label": "目前最高学历",
						"values": {
							"1": "本科",
							"2": "硕士",
							"3": "博士"
						}
					},
					{
						"id": "3044",
						"label": "专业",
						"values": {
							"1": "CS",
							"2": "MIS",
							"25": "DataScience/Analytics"
						}
					},
					{
						"id": "3091",
						"label": "面试结果",
						"values": {
							"1": "Pass",
							"2": "Fail",
							"3": "Other",
							"4": "WaitList"
						}
					},
					{
						"id": "3092",
						"label": "工作来源",
						"values": {
							"1": "内推",
							"2": "校园招聘会",
							"3": "网上海投",
							"4": "猎头",
							"5": "Other",
							"6": "实习ReturnOffer"
						}
					},
					{
						"id": "3298",
						"label": "体验",
						"values": {
							"1": "Neutral",
							"2": "Positive",
							"3": "Negative"
						}
					},
					{
						"id": "3299",
						"label": "难度",
						"values": {
							"1": "Hardest",
							"2": "Hard",
							"3": "Average",
							"4": "Easy",
							"5": "Easiest"
						}
					},
					{
						"id": "3120",
						"label": "地区",
						"values": {
							"1": "BayArea湾区",
							"2": "大西雅图地区",
							"3": "大纽约地区",
							"4": "大波士顿地区",
							"5": "德州地区",
							"6": "南加州地区",
							"7": "匹兹堡地区",
							"8": "芝加哥地区",
							"9": "DC地区",
							"10": "美国其他地区",
							"11": "加拿大",
							"12": "欧洲",
							"13": "澳大利亚",
							"14": "中国大陆",
							"20": "亚洲地区",
							"21": "南美地区",
							"22": "其他地区"
						}
					},
					{
						"id": "3019",
						"label": "相关工作经验范围",
						"values": {
							"1": "fresh grad 无实习或全职",
							"2": "短暂实习或全职不超过3个月",
							"3": "3个月-1年",
							"4": "1-3年",
							"5": "3-5年",
							"6": "5-10年",
							"7": "11-15年",
							"8": ">15年"
						}
					},
					{
						"id": "3239",
						"label": "相关工作经验年数"
					},
					{
						"id": "3047",
						"label": "公司名称"
					},
					{
						"id": "3109",
						"label": "应届or在职跳槽",
						"values": {
							"1": "应届毕业生",
							"2": "在职跳槽",
							"3": "其他"
						}
					},
					{
						"id": "3171",
						"label": "部门"
					},
					{
						"id": "3142",
						"label": "岗位类别",
						"values": {
							"1": "IC (Individual Contributor 技术岗，不管人)",
							"2": "TLM (Tech Lead Manager仅少数公司有)",
							"3": "Manager",
							"4": "Director",
							"5": "Sr Director",
							"6": "VP",
							"7": "SVP",
							"8": "CXO",
							"10": "Other"
						}
					},
					{
						"id": "3124",
						"label": "级别/title"
					},
					{
						"id": "3141",
						"label": "级别的数字Level"
					},
					{
						"id": "3121",
						"label": "base salary 一年工资",
						"locked": true
					},
					{
						"id": "3123",
						"label": "年终奖金Yearly Perf Bonus",
						"locked": true
					},
					{
						"id": "3122",
						"label": "Equity(RSU/Option)总价值(通常给四年的)",
						"locked": true
					},
					{
						"id": "3214",
						"label": "Equity种类",
						"values": {
							"1": "RSU",
							"2": "Option",
							"3": "None",
							"4": "Other"
						}
					},
					{
						"id": "3136",
						"label": "Equity Vesting schedule"
					},
					{
						"id": "3125",
						"label": "签字费sign on bonus第一年",
						"locked": true
					},
					{
						"id": "3225",
						"label": "签字费sign on bonus第二年"
					},
					{
						"id": "3126",
						"label": "搬家费 relocation"
					},
					{
						"id": "3129",
						"label": "打算去嘛",
						"values": {
							"1": "去",
							"2": "不去",
							"3": "不确定"
						}
					},
					{
						"id": "3235",
						"label": "目前所在地区",
						"values": {
							"1": "BayArea",
							"2": "Greater Seattle Area",
							"3": "Greater New York Area",
							"4": "Greater Boston Area",
							"5": "Texas",
							"6": "Southern California",
							"7": "Pittsburgh",
							"8": "Chicago",
							"9": "DC",
							"10": "美国其他地区"
						}
					},
					{
						"id": "3174",
						"label": "综合评价",
						"values": {
							"1": "★☆☆☆☆",
							"2": "★★☆☆☆",
							"3": "★★★☆☆",
							"4": "★★★★☆",
							"5": "★★★★★"
						}
					},
					{
						"id": "3159",
						"label": "在这家公司工作了多久",
						"values": {
							"1": "<3months",
							"2": "3-6months",
							"3": "6months-1year",
							"4": "1-2years",
							"5": "3-5years",
							"6": "5-10years",
							"7": ">10years"
						}
					},
					{
						"id": "3172",
						"label": "你还在这家公司吗",
						"values": {
							"1": "Current Employee, no plan about leaving in the next year",
							"2": "Current Employee, plan to quit in the next year",
							"3": "ExEmployee, quitted < 3months ago",
							"4": "ExEmployee, quitted 3-12months ago",
							"5": "ExEmployee, quitted >1year ago",
							"6": "Intern/Not Full time employee"
						}
					},
					{
						"id": "3165",
						"label": "你对公司商业前景有信心吗",
						"values": {
							"1": "Yes",
							"2": "No",
							"3": "Not sure"
						}
					},
					{
						"id": "3164",
						"label": "你觉得有清晰的发展空间吗",
						"values": {
							"1": "Yes",
							"2": "No"
						}
					},
					{
						"id": "3162",
						"label": "WLB-平均每周工作多久",
						"values": {
							"1": "<10 hours",
							"2": "10-20hours",
							"3": "20-30hours",
							"4": "30-40hours",
							"5": "40-50hours",
							"6": "50-60hours",
							"7": "60-80hours",
							"8": ">80hours"
						}
					},
					{
						"id": "3160",
						"label": "上次refresh多少钱",
						"values": {
							"1": "NA",
							"2": "<$10k",
							"3": "$10-20k",
							"4": "$20-30k",
							"5": "$30-50k",
							"6": "$50-100k",
							"7": "$100-250k",
							"8": "$250-500k",
							"9": "$500k-1m",
							"10": ">$1m"
						}
					},
					{
						"id": "3161",
						"label": "公司食堂",
						"values": {
							"1": "No free food, no easy access to paid food",
							"2": "No free food, paid options ok",
							"3": "Free food, barely edible",
							"4": "Free food, is ok",
							"5": "Free food, great"
						}
					},
					{
						"id": "3163",
						"label": "人员流动-你的director组内最近半年有多少人离职",
						"values": {
							"1": "0%",
							"2": "<5%",
							"3": "5-10%",
							"4": "10-20%",
							"5": ">20%",
							"6": "Not sure"
						}
					},
					{
						"id": "3168",
						"label": "周围做决定的人一般是谁",
						"values": {
							"1": "Engineer",
							"2": "PM",
							"3": "Business partner",
							"4": "Operations",
							"5": "Designer",
							"6": "Other"
						}
					},
					{
						"id": "3167",
						"label": "大部分同事上班状态",
						"values": {
							"1": "Rest and vest",
							"2": "Reasonable work ethics, not killing themselves over work",
							"3": "Hardworking, burn the midnight oil if necessary",
							"4": "Killing themselves over work"
						}
					},
					{
						"id": "3166",
						"label": "你身边政治斗争如何",
						"values": {
							"1": "Barely any",
							"2": "Some, but tolerable",
							"3": "Severe political battles",
							"4": "Fight all day, impossible to work"
						}
					},
					{
						"id": "3175",
						"label": "当初为什么选择来这家公司？"
					},
					{
						"id": "3176",
						"label": "如果已经离开这家公司，为什么选择离开？"
					},
					{
						"id": "3130",
						"label": "具体工作，组，tech stack等"
					},
					{
						"id": "3169",
						"label": "最满意的是什么"
					},
					{
						"id": "3170",
						"label": "最不满意的是什么"
					},
					{
						"id": "3131",
						"label": "你对这份工作最看重什么"
					},
					{
						"id": "3132",
						"label": "绿卡政策"
					},
					{
						"id": "3197",
						"label": "H1B政策"
					},
					{
						"id": "3371",
						"label": "被pip原因"
					},
					{
						"id": "3283",
						"label": "第一题Leetcode题号"
					},
					{
						"id": "3284",
						"label": "第二题Leetcode题号"
					},
					{
						"id": "3180",
						"label": "H1B类型",
						"values": {
							"1": "Regular",
							"2": "Advanced",
							"3": "Transfer"
						}
					},
					{
						"id": "3181",
						"label": "第几次抽签",
						"values": {
							"1": "第一次⭐",
							"2": "第二次⭐⭐",
							"3": "第三次⭐⭐⭐",
							"4": "第四次及以上⭐⭐⭐⭐"
						}
					},
					{
						"id": "3183",
						"label": "H1B最早通知方式",
						"values": {
							"1": "公司HR",
							"2": "律师事务所",
							"3": "SEVP状态",
							"4": "学校内部",
							"5": "支票被存"
						}
					},
					{
						"id": "3187",
						"label": "H1B结果通知时间"
					},
					{
						"id": "3188",
						"label": "H1B财政年度",
						"values": {
							"6": "2016",
							"7": "2017",
							"8": "2018",
							"9": "2019",
							"10": "2020",
							"11": "2021",
							"12": "2022",
							"13": "2023",
							"14": "2024",
							"15": "2025",
							"16": "2026",
							"17": "2027"
						}
					},
					{
						"id": "3190",
						"label": "H1B抽签结果",
						"values": {
							"1": "抽中✅",
							"2": "没中❌"
						}
					},
					{
						"id": "3202",
						"label": "H1B是否被批（拿到结果后来更新）",
						"values": {
							"1": "Approved",
							"2": "Rejected"
						}
					},
					{
						"id": "3201",
						"label": "H1B批准/拒绝通知时间"
					},
					{
						"id": "3213",
						"label": "H1B申请的专业名称"
					},
					{
						"id": "3189",
						"label": "H1B生效方式",
						"values": {
							"1": "美国境内Change of status",
							"2": "海外签证Consular Processing"
						}
					},
					{
						"id": "3182",
						"label": "H1B申请方式",
						"values": {
							"1": "DIY",
							"2": "公司指定律师",
							"3": "自己找的律师"
						}
					},
					{
						"id": "3184",
						"label": "公司规模",
						"values": {
							"1": "大型公司（2000人以上）",
							"2": "中型公司（200人以上）",
							"3": "小型公司（10人以上）",
							"4": "创业公司（不到10人）"
						}
					},
					{
						"id": "3191",
						"label": "USCIS Service Center",
						"values": {
							"1": "Vermont Service Center",
							"2": "California Service Center",
							"3": "Nebraska Service Center",
							"4": "Texas Service Center",
							"5": "Potomac Service Center",
							"6": "Not Sure"
						}
					},
					{
						"id": "3192",
						"label": "车品牌"
					},
					{
						"id": "3195",
						"label": "车品牌国家",
						"values": {
							"1": "欧洲车",
							"2": "美国车",
							"3": "日本车",
							"4": "韩国车",
							"5": "中国车",
							"6": "其他"
						}
					},
					{
						"id": "3193",
						"label": "车型"
					},
					{
						"id": "3194",
						"label": "车年份",
						"values": {
							"1": "早于2010",
							"2": "2011",
							"3": "2012",
							"4": "2013",
							"5": "2014",
							"6": "2015",
							"7": "2016",
							"8": "2017",
							"9": "2018",
							"10": "2019",
							"11": "2020",
							"12": "2021",
							"13": "2022",
							"14": "2023",
							"15": "2024",
							"16": "2025",
							"17": "2026",
							"18": "2027"
						}
					},
					{
						"id": "3196",
						"label": "车体类型",
						"values": {
							"1": "Sedan",
							"2": "Coupe",
							"3": "Crossover",
							"4": "SUV",
							"5": "Minivan/van",
							"6": "Track",
							"7": "Convertible",
							"8": "Wagon",
							"9": "other"
						}
					}
				],
				"snapshot": {
					"post_pattern": "^<!-- post:(\\d+) -->$",
					"volatile": [
						"^\\*\\*.+\\*\\*.* - \\*\\d{4}-\\d{2}-\\d{2}T[^*]+\\*.*$",
						"^\\*\\*Views:\\*\\* .*$",
						"^## Comments \\(\\d+\\)$",
						"^\\*Not included: .*\\*$",
						"^本帖(?:隐藏)?内容需要积分高于 \\d+ 才可浏览。?$"
					],
					"gap_pattern": "^\\*\\d+ more replies are not included \\(.*\\)\\.\\*$"
				},
				"filename": {
					"single": "{title}",
					"batch_item": "{id} - {title}",
					"batch": "{site}-{type}-{tagname}-{date}"
				}
			},
			"hostloc": {
				"schema_version": 1,
				"engine": "discuz-html",
				"transport": "gm",
				"enabled": true,
				"site": {
					"id": "hostloc",
					"name": "全球主机交流论坛",
					"base_url": "https://hostloc.com",
					"origins": ["https://hostloc.com"],
					"aliases": [
						"Hostloc",
						"hostloc.com",
						"主机交流"
					]
				},
				"activation": {
					"matches": ["https://hostloc.com/*"],
					"connect": ["self"]
				},
				"routes": [
					{
						"name": "thread",
						"kind": "thread",
						"pattern": "^/thread-(\\d+)-\\d+-\\d+\\.html$",
						"id_group": 1
					},
					{
						"name": "viewthread",
						"kind": "thread",
						"pattern": "^/forum\\.php$",
						"id_param": "tid",
						"query": { "mod": "viewthread" }
					},
					{
						"name": "forum",
						"kind": "listing",
						"pattern": "^/forum-(\\d+)-\\d+\\.html$",
						"id_group": 1
					},
					{
						"name": "forumdisplay",
						"kind": "listing",
						"pattern": "^/forum\\.php$",
						"id_param": "fid",
						"query": { "mod": "forumdisplay" },
						"query_keys": [
							"fid",
							"page",
							"filter",
							"typeid",
							"orderby"
						]
					},
					{
						"name": "guide",
						"kind": "listing",
						"pattern": "^/forum\\.php$",
						"id_param": "view",
						"query": { "mod": "guide" },
						"query_keys": ["view", "page"]
					}
				],
				"batch": { "layouts": [{
					"name": "threadlist",
					"route_names": [
						"forum",
						"forumdisplay",
						"guide"
					],
					"root_selector": "#threadlist, #threadlisttableid",
					"row_selector": "tbody[id^=\"normalthread_\"]",
					"link_selector": "a.xst",
					"exclude_selectors": [],
					"activity_selector": "td.by:last-of-type em span[title], td.by:last-of-type em a",
					"activity_attribute": "title",
					"fields": {
						"author": { "selector": "td.by cite" },
						"replies": { "selector": "td.num a" }
					}
				}] },
				"runtime": {
					"poll_ms": 500,
					"debounce_ms": 100,
					"timeout_ms": 3e4
				},
				"hide": {
					"enabled": true,
					"icon": "🙈",
					"max_reads": 30,
					"retry_minutes": 120,
					"rules": {}
				},
				"api": {
					"html_endpoint": "https://hostloc.com/thread-{thread_id}-{page}-1.html",
					"max_pages": 50,
					"page_size": 20,
					"page_delay": {
						"min_ms": 1e3,
						"max_ms": 2e3,
						"jitter": 0
					},
					"request": {
						"credentials": true,
						"accept": "text/html"
					}
				},
				"metadata": {
					"title_cleanup": "\\s+-\\s+.*$",
					"title_selectors": ["#thread_subject"],
					"tags": ["hostloc", "forum"],
					"source_url": "https://hostloc.com/thread-{thread_id}-1-1.html",
					"utc_offset": "+08:00"
				},
				"delimiter": "---",
				"comment": { "template": "**#{index} {author}** · *{date}*\n\n{content}\n" },
				"comments_header": { "template": "{delimiter}\n\n## Replies ({count})\n" },
				"not_included": { "template": "*Not included: {part} ({reason}).*" },
				"filename": {
					"single": "{title}",
					"batch_item": "{id} - {title}",
					"batch": "{site}-{type}-{tagname}-{date}"
				}
			},
			"kafan": {
				"schema_version": 1,
				"engine": "discuz-html",
				"transport": "gm",
				"enabled": true,
				"site": {
					"id": "kafan",
					"name": "卡饭论坛",
					"base_url": "https://bbs.kafan.cn",
					"origins": ["https://bbs.kafan.cn"],
					"aliases": ["卡饭", "kafan.cn"]
				},
				"activation": {
					"matches": ["https://bbs.kafan.cn/*"],
					"connect": ["self"]
				},
				"routes": [
					{
						"name": "thread",
						"kind": "thread",
						"pattern": "^/thread-(\\d+)-\\d+-\\d+\\.html$",
						"id_group": 1
					},
					{
						"name": "viewthread",
						"kind": "thread",
						"pattern": "^/forum\\.php$",
						"id_param": "tid",
						"query": { "mod": "viewthread" }
					},
					{
						"name": "forum",
						"kind": "listing",
						"pattern": "^/forum-(\\d+)-\\d+\\.html$",
						"id_group": 1
					},
					{
						"name": "forumdisplay",
						"kind": "listing",
						"pattern": "^/forum\\.php$",
						"id_param": "fid",
						"query": { "mod": "forumdisplay" },
						"query_keys": [
							"fid",
							"page",
							"filter",
							"typeid",
							"orderby"
						]
					},
					{
						"name": "guide",
						"kind": "listing",
						"pattern": "^/forum\\.php$",
						"id_param": "view",
						"query": { "mod": "guide" },
						"query_keys": ["view", "page"]
					}
				],
				"batch": { "layouts": [{
					"name": "threadlist",
					"route_names": [
						"forum",
						"forumdisplay",
						"guide"
					],
					"root_selector": "#threadlist, #threadlisttableid",
					"row_selector": "tbody[id^=\"normalthread_\"]",
					"link_selector": "a.xst",
					"exclude_selectors": [],
					"activity_selector": "td.by:last-of-type em span[title], td.by:last-of-type em a",
					"activity_attribute": "title",
					"fields": {
						"author": { "selector": "td.by cite" },
						"replies": { "selector": "td.num a" }
					}
				}] },
				"runtime": {
					"poll_ms": 500,
					"debounce_ms": 100,
					"timeout_ms": 3e4
				},
				"hide": {
					"enabled": true,
					"icon": "🙈",
					"max_reads": 30,
					"retry_minutes": 120,
					"rules": {}
				},
				"api": {
					"html_endpoint": "https://bbs.kafan.cn/thread-{thread_id}-{page}-1.html",
					"max_pages": 50,
					"page_size": 20,
					"page_delay": {
						"min_ms": 1e3,
						"max_ms": 2e3,
						"jitter": 0
					},
					"request": {
						"credentials": true,
						"accept": "text/html"
					}
				},
				"metadata": {
					"title_cleanup": "\\s+-\\s+.*$",
					"title_selectors": ["#thread_subject"],
					"tags": ["kafan", "forum"],
					"source_url": "https://bbs.kafan.cn/thread-{thread_id}-1-1.html",
					"utc_offset": "+08:00"
				},
				"delimiter": "---",
				"comment": { "template": "**#{index} {author}** · *{date}*\n\n{content}\n" },
				"comments_header": { "template": "{delimiter}\n\n## Replies ({count})\n" },
				"not_included": { "template": "*Not included: {part} ({reason}).*" },
				"filename": {
					"single": "{title}",
					"batch_item": "{id} - {title}",
					"batch": "{site}-{type}-{tagname}-{date}"
				}
			},
			"linuxdo": {
				"schema_version": 1,
				"engine": "discourse-raw",
				"transport": "fetch",
				"enabled": true,
				"site": {
					"id": "linuxdo",
					"name": "LINUX DO",
					"base_url": "https://linux.do",
					"origins": ["https://linux.do"],
					"aliases": ["linux.do", "LinuxDo"]
				},
				"activation": {
					"matches": ["https://linux.do/*"],
					"connect": ["self"]
				},
				"routes": [
					{
						"name": "thread",
						"kind": "thread",
						"pattern": "^/t/(?:[^/]+/)?(\\d+)(?:/\\d+)?/?$",
						"id_group": 1
					},
					{
						"name": "category",
						"kind": "listing",
						"pattern": "^/c/([^/]+)(?:/[^/]+)*/?$",
						"id_group": 1,
						"query_keys": [
							"page",
							"order",
							"ascending",
							"status",
							"q"
						]
					},
					{
						"name": "tag",
						"kind": "listing",
						"pattern": "^/tags?/([^/]+)/?$",
						"id_group": 1,
						"query_keys": [
							"page",
							"order",
							"ascending"
						]
					},
					{
						"name": "search",
						"kind": "listing",
						"pattern": "^/search/?$",
						"query_keys": [
							"q",
							"page",
							"expanded"
						]
					},
					{
						"name": "latest",
						"kind": "listing",
						"pattern": "^/(latest|new|top|hot)/?$",
						"id_group": 1,
						"query_keys": [
							"order",
							"ascending",
							"period",
							"page"
						]
					},
					{
						"name": "home",
						"kind": "entry",
						"pattern": "^/(?:categories)?/?$"
					}
				],
				"batch": {
					"layouts": [{
						"name": "topic-list",
						"route_names": [
							"category",
							"tag",
							"latest"
						],
						"root_selector": "#main-outlet",
						"row_selector": "tr.topic-list-item",
						"link_selector": "a.title[href*=\"/t/\"], a.raw-topic-link[href*=\"/t/\"]",
						"exclude_selectors": ["aside"],
						"activity_selector": ".activity .relative-date, .age .relative-date",
						"activity_attribute": "data-time",
						"fields": {
							"author": {
								"selector": ".posters a[data-user-card]",
								"attribute": "data-user-card"
							},
							"board": { "selector": ".badge-category__name" },
							"replies": { "selector": ".posts-map .number" }
						}
					}, {
						"name": "search-results",
						"route_names": ["search"],
						"root_selector": "#main-outlet",
						"row_selector": ".fps-result",
						"link_selector": "a.search-link[href*=\"/t/\"]",
						"title_selector": ".topic-title",
						"exclude_selectors": ["aside"],
						"fields": {}
					}],
					"label_selector": "h1"
				},
				"runtime": {
					"poll_ms": 500,
					"debounce_ms": 100,
					"timeout_ms": 3e4
				},
				"replies": {
					"enabled": true,
					"icon": "💬",
					"max_shown": 3,
					"refresh_minutes": 10,
					"retry_minutes": 120,
					"max_pages": 5,
					"excerpt_length": 300,
					"account_endpoint": "{base_url}/session/current.json",
					"account_field": "current_user.username",
					"list_endpoint": "{base_url}/user_actions.json?username={account}&filter=5&offset={offset}&limit={page_size}",
					"items": "user_actions",
					"first_cursor": "",
					"fields": {
						"thread_id": "topic_id",
						"id": "post_id",
						"text": "excerpt",
						"date": "created_at",
						"number": "post_number"
					},
					"text_format": "html",
					"reply_url": "{base_url}/t/{thread_id}/{number}",
					"page_size": 30
				},
				"hide": {
					"enabled": true,
					"icon": "🙈",
					"max_reads": 30,
					"retry_minutes": 120,
					"rules": {},
					"post": {
						"endpoint": "{base_url}/raw/{thread_id}/1",
						"text_format": "text",
						"keep_length": 4e3,
						"keep_days": 30,
						"delay": {
							"min_ms": 1500,
							"max_ms": 3e3
						}
					}
				},
				"api": {
					"raw_endpoint": "{base_url}/raw/{topic_id}?page={page}",
					"json_endpoint": "{base_url}/t/{topic_id}.json",
					"max_pages": 100,
					"page_size": 20,
					"page_delay": {
						"min_ms": 200,
						"max_ms": 200,
						"jitter": 0
					},
					"request": {
						"credentials": true,
						"accept": "text/plain"
					}
				},
				"metadata": {
					"title_cleanup": "[\\s\\-]+LINUX DO$",
					"title_selectors": ["#topic-title .fancy-title", "#topic-title h1"],
					"tags": ["linuxdo", "forum"],
					"source_url": "{base_url}/t/{topic_id}"
				},
				"page_separator": "\n\n---\n\n",
				"delimiter": "---",
				"not_included": { "template": "*Not included: {part} ({reason}).*" },
				"snapshot": {
					"post_pattern": "^\\S+ \\| \\d{4}-\\d{2}-\\d{2}[^|]* \\| #(\\d+)$",
					"volatile": [],
					"gap_pattern": "^\\*Not included: posts ×\\d+ .*\\*$"
				},
				"filename": {
					"single": "{title}",
					"batch_item": "{id} - {title}",
					"batch": "{site}-{type}-{tagname}-{date}"
				}
			},
			"reddit": {
				"schema_version": 1,
				"engine": "reddit-json",
				"transport": "gm",
				"enabled": true,
				"site": {
					"id": "reddit",
					"name": "Reddit",
					"base_url": "https://www.reddit.com",
					"origins": ["https://www.reddit.com", "https://old.reddit.com"],
					"aliases": ["reddit.com"]
				},
				"activation": {
					"matches": ["https://www.reddit.com/*", "https://old.reddit.com/*"],
					"connect": ["www.reddit.com"]
				},
				"routes": [
					{
						"name": "thread",
						"kind": "thread",
						"pattern": "^/(?:r|u|user)/[^/]+/comments/([a-z0-9]+)(?:/[^/]*(?:/[a-z0-9]+)?)?/?$",
						"id_group": 1
					},
					{
						"name": "short-thread",
						"kind": "thread",
						"pattern": "^/comments/([a-z0-9]+)(?:/[^/]*)?/?$",
						"id_group": 1
					},
					{
						"name": "subreddit",
						"kind": "listing",
						"pattern": "^/r/([^/]+)(?:/(?:hot|new|top|rising|controversial|best))?/?$",
						"id_group": 1,
						"query_keys": [
							"t",
							"after",
							"count"
						]
					},
					{
						"name": "user",
						"kind": "listing",
						"pattern": "^/(?:u|user)/([^/]+)(?:/submitted)?/?$",
						"id_group": 1,
						"query_keys": [
							"sort",
							"t",
							"after",
							"count"
						]
					},
					{
						"name": "home",
						"kind": "listing",
						"pattern": "^/(?:(?:hot|new|top|rising|best)/?)?$",
						"query_keys": [
							"t",
							"after",
							"count"
						]
					}
				],
				"batch": { "layouts": [{
					"name": "shreddit-feed",
					"route_names": [
						"subreddit",
						"user",
						"home"
					],
					"root_selector": "main",
					"row_selector": "article:has(shreddit-post)",
					"link_selector": "shreddit-post a[slot=\"full-post-link\"], shreddit-post a[slot=\"title\"]",
					"title_selector": "shreddit-post",
					"title_attribute": "post-title",
					"exclude_selectors": ["#right-sidebar-container", "aside"],
					"fields": {
						"author": {
							"selector": "shreddit-post",
							"attribute": "author"
						},
						"board": {
							"selector": "shreddit-post",
							"attribute": "subreddit-prefixed-name"
						},
						"replies": {
							"selector": "shreddit-post",
							"attribute": "comment-count"
						}
					}
				}, {
					"name": "old-sitetable",
					"route_names": [
						"subreddit",
						"user",
						"home"
					],
					"root_selector": "#siteTable",
					"row_selector": ".thing.link",
					"link_selector": "a.comments",
					"title_selector": "a.title",
					"exclude_selectors": [".promoted", ".side"],
					"fields": {
						"author": { "attribute": "data-author" },
						"board": { "attribute": "data-subreddit" },
						"replies": { "attribute": "data-comments-count" }
					}
				}] },
				"runtime": {
					"poll_ms": 500,
					"debounce_ms": 100,
					"timeout_ms": 3e4,
					"batch_min_ms": 3e3,
					"batch_max_ms": 6e3
				},
				"replies": {
					"enabled": true,
					"icon": "💬",
					"max_shown": 3,
					"refresh_minutes": 10,
					"retry_minutes": 120,
					"max_pages": 3,
					"excerpt_length": 300,
					"account_endpoint": "{base_url}/api/me.json",
					"account_field": "data.name",
					"list_endpoint": "{base_url}/user/{account}/comments.json?raw_json=1&limit={page_size}&after={cursor}",
					"items": "data.children",
					"next_cursor": "data.after",
					"first_cursor": "",
					"fields": {
						"thread_id": "data.link_id",
						"id": "data.id",
						"text": "data.body",
						"date": "data.created_utc"
					},
					"thread_id_pattern": "^t3_([a-z0-9]+)$",
					"text_format": "text",
					"reply_url": "{base_url}/comments/{thread_id}/_/{id}/",
					"page_size": 100
				},
				"hide": {
					"enabled": true,
					"icon": "🙈",
					"max_reads": 30,
					"retry_minutes": 120,
					"rules": {}
				},
				"api": {
					"json_endpoint": "{base_url}/by_id/t3_{thread_id}.json?raw_json=1",
					"thread_endpoint": "{base_url}/comments/{thread_id}.json?raw_json=1&limit=500",
					"posts_endpoint": "{base_url}/api/morechildren.json?api_type=json&raw_json=1&link_id=t3_{thread_id}&children={children}",
					"nested_endpoint": "{base_url}/comments/{thread_id}/_/{post_id}.json?raw_json=1&limit=500",
					"max_pages": 20,
					"page_size": 20,
					"page_delay": {
						"min_ms": 1e3,
						"max_ms": 2e3,
						"jitter": 0
					},
					"request": {
						"credentials": true,
						"accept": "application/json"
					}
				},
				"metadata": {
					"title_cleanup": "\\s:\\s(?:r/)?[\\w-]+$",
					"title_selectors": ["h1[slot=\"title\"]", ".top-matter a.title"],
					"tags": ["reddit"],
					"source_url": "{base_url}/comments/{thread_id}"
				},
				"delimiter": "---",
				"comment": { "template": "<!-- post:{id} -->\n**u/{author}** · {score} points · *{date}*\n\n{content}\n" },
				"comments_header": { "template": "\n{delimiter}\n\n## Comments ({count})\n" },
				"not_included": { "template": "*Not included: {part} ({reason}).*" },
				"snapshot": {
					"post_pattern": "^<!-- post:([a-z0-9]+) -->$",
					"volatile": ["^\\*\\*u/.+\\*\\* · .* points · \\*.*\\*$", "^## Comments \\(\\d+\\)$"],
					"gap_pattern": "^\\*\\d+ more (?:reply|replies) not included \\(.*\\)\\.\\*$"
				},
				"filename": {
					"single": "{title}",
					"batch_item": "{id} - {title}",
					"batch": "{site}-{type}-{tagname}-{date}"
				}
			},
			"right": {
				"schema_version": 1,
				"engine": "discuz-html",
				"transport": "gm",
				"enabled": true,
				"site": {
					"id": "right",
					"name": "恩山无线论坛",
					"base_url": "https://www.right.com.cn",
					"origins": ["https://www.right.com.cn"],
					"aliases": ["恩山", "right.com.cn"]
				},
				"activation": {
					"matches": ["https://www.right.com.cn/forum/*"],
					"connect": ["self"]
				},
				"routes": [
					{
						"name": "thread",
						"kind": "thread",
						"pattern": "^/forum/thread-(\\d+)-\\d+-\\d+\\.html$",
						"id_group": 1
					},
					{
						"name": "viewthread",
						"kind": "thread",
						"pattern": "^/forum/forum\\.php$",
						"id_param": "tid",
						"query": { "mod": "viewthread" }
					},
					{
						"name": "forum",
						"kind": "listing",
						"pattern": "^/forum/forum-(\\d+)-\\d+\\.html$",
						"id_group": 1
					},
					{
						"name": "forumdisplay",
						"kind": "listing",
						"pattern": "^/forum/forum\\.php$",
						"id_param": "fid",
						"query": { "mod": "forumdisplay" },
						"query_keys": [
							"fid",
							"page",
							"filter",
							"typeid",
							"orderby"
						]
					},
					{
						"name": "guide",
						"kind": "listing",
						"pattern": "^/forum/forum\\.php$",
						"id_param": "view",
						"query": { "mod": "guide" },
						"query_keys": ["view", "page"]
					}
				],
				"batch": { "layouts": [{
					"name": "threadlist",
					"route_names": [
						"forum",
						"forumdisplay",
						"guide"
					],
					"root_selector": "#threadlist, #threadlisttableid",
					"row_selector": "tbody[id^=\"normalthread_\"]",
					"link_selector": "a.xst",
					"exclude_selectors": [],
					"activity_selector": "td.by:last-of-type em span[title], td.by:last-of-type em a",
					"activity_attribute": "title",
					"fields": {
						"author": { "selector": "td.by cite" },
						"replies": { "selector": "td.num a" }
					}
				}] },
				"runtime": {
					"poll_ms": 500,
					"debounce_ms": 100,
					"timeout_ms": 3e4
				},
				"hide": {
					"enabled": true,
					"icon": "🙈",
					"max_reads": 30,
					"retry_minutes": 120,
					"rules": {}
				},
				"api": {
					"html_endpoint": "https://www.right.com.cn/forum/thread-{thread_id}-{page}-1.html",
					"max_pages": 50,
					"page_size": 20,
					"page_delay": {
						"min_ms": 1e3,
						"max_ms": 2e3,
						"jitter": 0
					},
					"request": {
						"credentials": true,
						"accept": "text/html"
					}
				},
				"metadata": {
					"title_cleanup": "\\s+-\\s+.*$",
					"title_selectors": ["#thread_subject"],
					"tags": ["right", "forum"],
					"source_url": "https://www.right.com.cn/forum/thread-{thread_id}-1-1.html",
					"utc_offset": "+08:00"
				},
				"delimiter": "---",
				"comment": { "template": "**#{index} {author}** · *{date}*\n\n{content}\n" },
				"comments_header": { "template": "{delimiter}\n\n## Replies ({count})\n" },
				"not_included": { "template": "*Not included: {part} ({reason}).*" },
				"filename": {
					"single": "{title}",
					"batch_item": "{id} - {title}",
					"batch": "{site}-{type}-{tagname}-{date}"
				}
			},
			"uscardforum": {
				"schema_version": 1,
				"engine": "discourse-raw",
				"transport": "fetch",
				"enabled": true,
				"site": {
					"id": "uscardforum",
					"name": "US Card Forum",
					"base_url": "https://www.uscardforum.com",
					"origins": ["https://www.uscardforum.com"],
					"aliases": ["USCardForum"]
				},
				"activation": {
					"matches": ["https://www.uscardforum.com/*"],
					"connect": ["self"]
				},
				"routes": [
					{
						"name": "thread",
						"kind": "thread",
						"pattern": "^/t/(?:[^/]+/)?(\\d+)(?:/\\d+)?/?$",
						"id_group": 1
					},
					{
						"name": "category",
						"kind": "listing",
						"pattern": "^/c/([^/]+)(?:/[^/]+)*/?$",
						"id_group": 1,
						"query_keys": [
							"page",
							"order",
							"ascending",
							"status",
							"q"
						]
					},
					{
						"name": "tag",
						"kind": "listing",
						"pattern": "^/tags?/([^/]+)/?$",
						"id_group": 1,
						"query_keys": [
							"page",
							"order",
							"ascending"
						]
					},
					{
						"name": "search",
						"kind": "listing",
						"pattern": "^/search/?$",
						"query_keys": [
							"q",
							"page",
							"expanded"
						]
					},
					{
						"name": "bookmarks",
						"kind": "listing",
						"pattern": "^/u/([^/]+)/activity/bookmarks/?$",
						"id_group": 1,
						"query_keys": ["q"]
					},
					{
						"name": "latest",
						"kind": "listing",
						"pattern": "^/(latest|new|top|hot)/?$",
						"id_group": 1,
						"query_keys": [
							"order",
							"ascending",
							"period",
							"page"
						]
					},
					{
						"name": "home",
						"kind": "entry",
						"pattern": "^/(?:categories)?/?$"
					}
				],
				"batch": {
					"layouts": [{
						"name": "topic-list",
						"route_names": [
							"category",
							"tag",
							"latest",
							"bookmarks"
						],
						"root_selector": "#main-outlet",
						"row_selector": "tr.topic-list-item",
						"link_selector": "a.title[href*=\"/t/\"], a.raw-topic-link[href*=\"/t/\"]",
						"exclude_selectors": ["aside"],
						"activity_selector": ".activity .relative-date, .age .relative-date",
						"activity_attribute": "data-time",
						"fields": {
							"author": {
								"selector": ".posters a[data-user-card]",
								"attribute": "data-user-card"
							},
							"board": { "selector": ".badge-category__name" },
							"replies": { "selector": ".posts-map .number" }
						}
					}, {
						"name": "search-results",
						"route_names": ["search"],
						"root_selector": "#main-outlet",
						"row_selector": ".fps-result",
						"link_selector": "a.search-link[href*=\"/t/\"]",
						"title_selector": ".topic-title",
						"exclude_selectors": ["aside"],
						"fields": {}
					}],
					"label_selector": "h1"
				},
				"runtime": {
					"poll_ms": 500,
					"debounce_ms": 100,
					"timeout_ms": 3e4,
					"batch_min_ms": 3e3,
					"batch_max_ms": 6e3
				},
				"watch": {
					"enabled": false,
					"list_endpoint": "{base_url}/latest.json",
					"items": "topic_list.topics",
					"fields": {
						"id": "id",
						"title": "title",
						"replies": "posts_count",
						"views": "views",
						"likes": "like_count",
						"created": "created_at",
						"tags": "tags"
					},
					"interval_minutes": 60,
					"max_saves": 5,
					"min_new_replies": 20,
					"rules": [
						{
							"name": "lounge",
							"text": "lounge|休息室|低调|闷声|速删|阅后即焚"
						},
						{
							"name": "glitch",
							"text": "\\bbug\\b|glitch|(?:price|pricing) (?:error|mistake)|(?:错|标错)价|神价|漏洞"
						},
						{
							"name": "hot",
							"min_replies": 100,
							"max_age_hours": 72
						}
					]
				},
				"replies": {
					"enabled": true,
					"icon": "💬",
					"max_shown": 3,
					"refresh_minutes": 10,
					"retry_minutes": 120,
					"max_pages": 5,
					"excerpt_length": 300,
					"account_endpoint": "{base_url}/session/current.json",
					"account_field": "current_user.username",
					"list_endpoint": "{base_url}/user_actions.json?username={account}&filter=5&offset={offset}&limit={page_size}",
					"items": "user_actions",
					"first_cursor": "",
					"fields": {
						"thread_id": "topic_id",
						"id": "post_id",
						"text": "excerpt",
						"date": "created_at",
						"number": "post_number"
					},
					"text_format": "html",
					"reply_url": "{base_url}/t/{thread_id}/{number}",
					"page_size": 60
				},
				"hide": {
					"enabled": true,
					"icon": "🙈",
					"max_reads": 30,
					"retry_minutes": 120,
					"rules": {},
					"post": {
						"endpoint": "{base_url}/raw/{thread_id}/1",
						"text_format": "text",
						"keep_length": 4e3,
						"keep_days": 30,
						"delay": {
							"min_ms": 1500,
							"max_ms": 3e3
						}
					}
				},
				"api": {
					"raw_endpoint": "{base_url}/raw/{topic_id}?page={page}",
					"json_endpoint": "{base_url}/t/{topic_id}.json",
					"max_pages": 100,
					"page_size": 20,
					"page_delay": {
						"min_ms": 500,
						"max_ms": 1e3,
						"jitter": 0
					},
					"request": {
						"credentials": true,
						"accept": "text/plain"
					},
					"id_extraction": { "patterns": ["/t/[^/]+/(\\d+)", "/t/(\\d+)"] }
				},
				"metadata": {
					"title_cleanup": "[\\s\\-]+(美国信用卡指南|US Card Forum)$",
					"title_selectors": ["#topic-title .fancy-title", "#topic-title h1"],
					"tags": [
						"uscardforum",
						"forum",
						"credit-cards"
					],
					"source_url": "{base_url}/t/{topic_id}"
				},
				"http": { "challenge_markers": ["Just a moment", "cf-challenge"] },
				"page_separator": "\n\n---\n\n",
				"delimiter": "---",
				"not_included": { "template": "*Not included: {part} ({reason}).*" },
				"snapshot": {
					"post_pattern": "^\\S+ \\| \\d{4}-\\d{2}-\\d{2}[^|]* \\| #(\\d+)$",
					"volatile": [],
					"gap_pattern": "^\\*Not included: posts ×\\d+ .*\\*$"
				},
				"filename": {
					"single": "{title}",
					"batch_item": "{id} - {title}",
					"batch": "{site}-{type}-{tagname}-{date}"
				}
			},
			"v2ex": {
				"schema_version": 1,
				"engine": "v2ex-api",
				"transport": "gm",
				"enabled": true,
				"site": {
					"id": "v2ex",
					"name": "V2EX",
					"base_url": "https://www.v2ex.com",
					"origins": ["https://www.v2ex.com", "https://v2ex.com"],
					"aliases": ["v2ex.com"]
				},
				"activation": {
					"matches": ["https://www.v2ex.com/*", "https://v2ex.com/*"],
					"connect": ["www.v2ex.com"]
				},
				"routes": [
					{
						"name": "thread",
						"kind": "thread",
						"pattern": "^/t/(\\d+)/?$",
						"id_group": 1
					},
					{
						"name": "node",
						"kind": "listing",
						"pattern": "^/go/([^/]+)/?$",
						"id_group": 1,
						"query_keys": ["p"]
					},
					{
						"name": "tag",
						"kind": "listing",
						"pattern": "^/tag/([^/]+)/?$",
						"id_group": 1,
						"query_keys": ["p"]
					},
					{
						"name": "recent",
						"kind": "listing",
						"pattern": "^/(recent)/?$",
						"id_group": 1,
						"query_keys": ["p"]
					},
					{
						"name": "member",
						"kind": "listing",
						"pattern": "^/member/([^/]+)/topics/?$",
						"id_group": 1,
						"query_keys": ["p"]
					},
					{
						"name": "home",
						"kind": "listing",
						"pattern": "^/$",
						"query_keys": ["tab"]
					}
				],
				"batch": { "layouts": [{
					"name": "topic-list",
					"route_names": [
						"node",
						"tag",
						"recent",
						"member",
						"home"
					],
					"root_selector": "#Main",
					"row_selector": ".cell.item, #TopicsNode > .cell",
					"link_selector": "a.topic-link[href^=\"/t/\"]",
					"exclude_selectors": ["#Rightbar"],
					"activity_selector": ".topic_info span[title]",
					"activity_attribute": "title",
					"fields": {
						"author": { "selector": ".topic_info strong a[href^=\"/member/\"]" },
						"board": { "selector": ".topic_info a.node" },
						"replies": { "selector": "a.count_livid, a.count_orange" }
					}
				}] },
				"runtime": {
					"poll_ms": 500,
					"debounce_ms": 100,
					"timeout_ms": 3e4
				},
				"hide": {
					"enabled": true,
					"icon": "🙈",
					"max_reads": 30,
					"retry_minutes": 120,
					"rules": {}
				},
				"api": {
					"thread_endpoint": "{base_url}/api/topics/show.json?id={thread_id}",
					"posts_endpoint": "{base_url}/api/replies/show.json?topic_id={thread_id}",
					"html_endpoint": "{base_url}/t/{thread_id}?p={page}",
					"max_pages": 50,
					"page_size": 20,
					"page_delay": {
						"min_ms": 300,
						"max_ms": 600,
						"jitter": 0
					},
					"request": {
						"credentials": true,
						"accept": "application/json"
					}
				},
				"metadata": {
					"title_cleanup": "\\s+-\\s+V2EX$",
					"title_selectors": ["#Main .header h1"],
					"tags": ["v2ex", "forum"],
					"source_url": "{base_url}/t/{thread_id}"
				},
				"delimiter": "---",
				"comment": { "template": "**#{index} {author}** · *{date}*\n\n{content}\n" },
				"comments_header": { "template": "\n{delimiter}\n\n## Replies ({count})\n" },
				"not_included": { "template": "*Not included: {part} ({reason}).*" },
				"supplement": { "template": "\n### Supplement {index} · *{date}*\n\n{content}\n" },
				"filename": {
					"single": "{title}",
					"batch_item": "{id} - {title}",
					"batch": "{site}-{type}-{tagname}-{date}"
				}
			}
		},
		"templates": {
			"document": {
				"enabled": true,
				"template": "{frontmatter}\n\n{content}\n"
			},
			"frontmatter": {
				"enabled": true,
				"fields": [
					"author",
					"date",
					"description",
					"downloaded",
					"source",
					"tags",
					"title"
				]
			},
			"content": { "separator": "\n\n---\n\n" },
			"comment": {
				"enabled": true,
				"template": "## Comment {index} - {author}\n**Posted:** {date}\n\n{content}\n"
			},
			"snapshot": {
				"removed": "No longer on the site ({date}); kept from the saved copy.",
				"earlier": "Earlier version, saved {date}"
			},
			"filename": {
				"single": "[{id}] {title}",
				"batch_item": "{index} - [{id}] {title}",
				"batch": "[{date}] [{site}] [{type}] [{id}] {tagname}"
			}
		}
	};
	async function initializeConfig() {
		const existing = await GM.getValue(OVERRIDES_STORAGE_KEY, null);
		const migration = migrateLegacyOverrides(await GM.getValue("markify_templates", null), existing);
		if (existing === null) {
			if (migration.backup != null && await GM.getValue("markify_templates_backup_v1", null) === null) await GM.setValue(LEGACY_BACKUP_STORAGE_KEY, migration.backup);
			applyUserOverrides(compiledConfig.adapters, migration.overrides);
			await GM.setValue(OVERRIDES_STORAGE_KEY, migration.overrides);
		}
		for (const warning of migration.warnings) console.warn("[Markify config]", warning);
		setConfig({
			...compiledConfig,
			adapters: applyUserOverrides(compiledConfig.adapters, migration.overrides)
		});
	}
	async function loadOverrides() {
		return parseUserOverrides(await GM.getValue(OVERRIDES_STORAGE_KEY, {
			schema_version: 1,
			global: {},
			sites: {}
		}));
	}
	async function saveOverrides(input) {
		const overrides = parseUserOverrides(input);
		applyUserOverrides(compiledConfig.adapters, overrides);
		await GM.setValue(OVERRIDES_STORAGE_KEY, overrides);
	}
	async function resetOverridesForSite(siteId) {
		await saveOverrides(resetSiteOverrides(await loadOverrides(), siteId));
	}
	function getProfiles() {
		return getConfig().adapters;
	}
	function abortError() {
		return new DOMException("Download cancelled", "AbortError");
	}
	function createGMFetcher(timeoutMs, request = (details) => GM.xmlHttpRequest(details)) {
		return { get(url, options = {}) {
			return new Promise((resolve, reject) => {
				if (options.signal?.aborted) {
					reject(abortError());
					return;
				}
				let settled = false;
				let handle;
				const finish = (response, error) => {
					if (settled) return;
					settled = true;
					options.signal?.removeEventListener("abort", cancel);
					if (error) reject(error);
					else resolve(response);
				};
				const cancel = () => {
					finish(void 0, abortError());
					handle?.abort?.();
				};
				options.signal?.addEventListener("abort", cancel, { once: true });
				try {
					handle = request({
						method: "GET",
						url,
						headers: options.headers,
						timeout: options.timeoutMs ?? timeoutMs,
						anonymous: options.credentials === false,
						onload: (response) => finish({
							status: response.status,
							ok: response.status >= 200 && response.status < 300,
							text: response.responseText
						}),
						onerror: () => finish(void 0, new Error("Network request failed")),
						ontimeout: () => finish(void 0, new Error("Request timed out")),
						onabort: () => finish(void 0, abortError())
					});
					if (options.signal?.aborted && !settled) cancel();
				} catch (error) {
					finish(void 0, error instanceof Error ? error : new Error(String(error)));
				}
			});
		} };
	}
	function createFetchFetcher(timeoutMs, fetchImpl = fetch) {
		return { async get(url, options = {}) {
			if (options.signal?.aborted) throw abortError();
			const controller = new AbortController();
			const cancel = () => controller.abort(options.signal?.reason);
			options.signal?.addEventListener("abort", cancel, { once: true });
			const timer = setTimeout(() => controller.abort(new Error("Request timed out")), options.timeoutMs ?? timeoutMs);
			try {
				const response = await fetchImpl(url, {
					headers: options.headers,
					credentials: options.credentials === true ? "include" : options.credentials === false ? "omit" : "same-origin",
					signal: controller.signal
				});
				return {
					status: response.status,
					ok: response.ok,
					text: await responseText(response)
				};
			} finally {
				clearTimeout(timer);
				options.signal?.removeEventListener("abort", cancel);
			}
		} };
	}
	function createProfileFetcher(profile) {
		return profile.transport === "gm" ? createGMFetcher(profile.runtime.timeout_ms) : createFetchFetcher(profile.runtime.timeout_ms);
	}
	var NavigationController = class {
		options;
		timer;
		key;
		lastUrl = "";
		active = false;
		interval = 0;
		constructor(options) {
			this.options = options;
		}
		start() {
			if (this.active) return;
			this.active = true;
			this.key = void 0;
			this.lastUrl = "";
			this.options.window.addEventListener("popstate", this.check);
			this.options.window.addEventListener("hashchange", this.check);
			this.check();
			if (!this.timer) this.setPoll(this.options.fallbackPollMs ?? 500);
		}
		setPoll(milliseconds) {
			if (this.timer && this.interval === milliseconds) return;
			clearInterval(this.timer);
			this.interval = milliseconds;
			this.timer = setInterval(this.check, milliseconds);
		}
		check = () => {
			if (!this.active) return;
			const url = this.options.window.location.href;
			if (url === this.lastUrl) return;
			this.lastUrl = url;
			try {
				const route = this.options.resolve(url);
				this.setPoll(route?.pollMs ?? this.options.fallbackPollMs ?? 500);
				const key = route?.key ?? null;
				if (key !== this.key) {
					this.key = key;
					this.options.onRoute(route, url);
				}
			} catch (error) {
				this.key = null;
				this.options.onRoute(null, url);
				this.options.onError(error);
			}
		};
		stop() {
			this.active = false;
			clearInterval(this.timer);
			this.timer = void 0;
			this.options.window.removeEventListener("popstate", this.check);
			this.options.window.removeEventListener("hashchange", this.check);
		}
	};
	function activityOf(element, layout, utcOffset) {
		if (!layout.activity_selector) return void 0;
		for (const node of Array.from(element.querySelectorAll(layout.activity_selector))) {
			const raw = (layout.activity_attribute && node.getAttribute(layout.activity_attribute) || node.textContent)?.trim();
			if (!raw) continue;
			if (/^\d+$/.test(raw)) {
				const number = Number(raw);
				return new Date(number < 1e12 ? number * 1e3 : number).toISOString();
			}
			if (utcOffset && !/T|[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) {
				const forum = parseForumDate(raw, utcOffset);
				if (/^\d{4}-\d{2}-\d{2}T/.test(forum)) return forum;
			}
			const time = Date.parse(raw);
			if (Number.isFinite(time)) return new Date(time).toISOString();
		}
	}
	function fieldsOf(element, layout) {
		return Object.fromEntries(Object.entries(layout.fields).flatMap(([name, { selector, attribute }]) => {
			const node = selector ? element.querySelector(selector) : element;
			const value = (attribute ? node?.getAttribute(attribute) : node?.textContent)?.trim();
			return value ? [[name, value]] : [];
		}));
	}
	var ProfileBatchCapability = class {
		profile;
		fetchContent;
		document;
		currentURL;
		diagnostic;
		constructor(profile, fetchContent, environment = {}) {
			this.profile = profile;
			this.fetchContent = fetchContent;
			this.document = environment.document ?? document;
			this.currentURL = environment.url ?? (() => window.location.href);
			this.diagnostic = {
				site: profile.site.id,
				status: "unsupported",
				count: 0
			};
		}
		get siteId() {
			return this.profile.site.id;
		}
		get debounceMs() {
			return this.profile.runtime.debounce_ms;
		}
		get filename() {
			return this.profile.filename;
		}
		get pageKey() {
			return classifyRoute(this.currentURL(), this.profile)?.key ?? this.currentURL();
		}
		isListingPage() {
			return classifyRoute(this.currentURL(), this.profile)?.kind === "listing";
		}
		extractRows() {
			const route = classifyRoute(this.currentURL(), this.profile);
			this.diagnostic = {
				site: this.siteId,
				route: route?.name,
				status: "unsupported",
				count: 0
			};
			if (route?.kind !== "listing") return [];
			for (const layout of this.profile.batch.layouts) {
				if (!layout.route_names.includes(route.name)) continue;
				try {
					const roots = Array.from(this.document.querySelectorAll(layout.root_selector));
					if (!roots.length) continue;
					if (layout.loading_selector && roots.some((root) => root.querySelector(layout.loading_selector))) {
						this.diagnostic = {
							...this.diagnostic,
							layout: layout.name,
							status: "loading"
						};
						return [];
					}
					const rows = [];
					const seen = new Set();
					for (const root of roots) for (const element of Array.from(root.querySelectorAll(layout.row_selector))) {
						if (layout.exclude_selectors.some((selector) => element.closest(selector))) continue;
						const links = Array.from(element.querySelectorAll(layout.link_selector));
						if (element.matches(layout.link_selector)) links.unshift(element);
						for (const link of links) {
							const href = link.getAttribute("href");
							if (!href) continue;
							let url;
							try {
								url = new URL(href, route.url);
							} catch {
								continue;
							}
							const thread = classifyRoute(url.href, this.profile);
							if (thread?.kind !== "thread" || !thread.id || seen.has(thread.id)) continue;
							const titleNode = layout.title_selector ? element.querySelector(layout.title_selector) : link;
							const title = layout.title_attribute ? titleNode?.getAttribute(layout.title_attribute)?.trim() || titleNode?.textContent?.trim() : titleNode?.textContent?.trim();
							if (!title) continue;
							seen.add(thread.id);
							rows.push({
								id: thread.id,
								title,
								url: url.href,
								element,
								link,
								activity: activityOf(element, layout, this.profile.metadata?.utc_offset),
								fields: fieldsOf(element, layout)
							});
							break;
						}
					}
					if (rows.length) {
						this.diagnostic = {
							...this.diagnostic,
							layout: layout.name,
							status: "ready",
							count: rows.length
						};
						return rows;
					}
					if (layout.empty_selector && roots.some((root) => root.querySelector(layout.empty_selector))) {
						this.diagnostic = {
							...this.diagnostic,
							layout: layout.name,
							status: "empty"
						};
						return [];
					}
				} catch (error) {
					throw new Error(`[${this.siteId}] batch.layouts.${layout.name}: ${error instanceof Error ? error.message : String(error)}`);
				}
			}
			return [];
		}
		fetchItem(id, onProgress, signal, item) {
			return this.fetchContent(id, onProgress, signal, item);
		}
		getFilenameContext() {
			const route = classifyRoute(this.currentURL(), this.profile);
			if (route?.kind !== "listing") throw new Error(`[${this.siteId}] Not a supported listing`);
			const id = route.id ?? route.url.searchParams.get("q") ?? route.name;
			const labelNode = this.profile.batch.label_selector ? this.document.querySelector(this.profile.batch.label_selector) : null;
			const label = (this.profile.batch.label_attribute ? labelNode?.getAttribute(this.profile.batch.label_attribute) : labelNode?.textContent)?.trim();
			return {
				site: this.siteId,
				type: route.name,
				id,
				tagname: label || id
			};
		}
	};
	var n = (n) => new DataView(new ArrayBuffer(n)), e = (n) => new Uint8Array(n.buffer || n), t = (n) => new TextEncoder().encode(String(n)), o = (n) => Math.min(0xffffffff, Number(n)), r = (n) => Math.min(65535, Number(n));
	function i(n, o, r) {
		void 0 === o || o instanceof Date || (o = new Date(o));
		const i = void 0 !== n;
		if (r || (r = i ? 436 : 509), n instanceof File) return {
			isFile: i,
			t: o || new Date(n.lastModified),
			bytes: n.stream(),
			mode: r
		};
		if (n instanceof Response) return {
			isFile: i,
			t: o || new Date(n.headers.get("Last-Modified") || Date.now()),
			bytes: n.body,
			mode: r
		};
		if (void 0 === o) o = new Date();
		else if (isNaN(o)) throw new Error("Invalid modification date.");
		if (!i) return {
			isFile: i,
			t: o,
			mode: r
		};
		if ("string" == typeof n) return {
			isFile: i,
			t: o,
			bytes: t(n),
			mode: r
		};
		if (n instanceof Blob) return {
			isFile: i,
			t: o,
			bytes: n.stream(),
			mode: r
		};
		if (n instanceof Uint8Array || n instanceof ReadableStream) return {
			isFile: i,
			t: o,
			bytes: n,
			mode: r
		};
		if (n instanceof ArrayBuffer || ArrayBuffer.isView(n)) return {
			isFile: i,
			t: o,
			bytes: e(n),
			mode: r
		};
		if (Symbol.asyncIterator in n) return {
			isFile: i,
			t: o,
			bytes: f(n[Symbol.asyncIterator]()),
			mode: r
		};
		throw new TypeError("Unsupported input format.");
	}
	function f(n, e = n) {
		return new ReadableStream({
			async pull(e) {
				let t = 0;
				for (; e.desiredSize > t;) {
					const o = await n.next();
					if (!o.value) {
						e.close();
						break;
					}
					{
						const n = a(o.value);
						e.enqueue(n), t += n.byteLength;
					}
				}
			},
			async cancel(n) {
				await e.throw?.(n);
			}
		});
	}
	function a(n) {
		return "string" == typeof n ? t(n) : n instanceof Uint8Array ? n : e(n);
	}
	function s(n, o, r) {
		let [i, f] = function(n) {
			return n ? n instanceof Uint8Array ? [n, 1] : ArrayBuffer.isView(n) || n instanceof ArrayBuffer ? [e(n), 1] : [t(n), 0] : [void 0, 0];
		}(o);
		if (n instanceof File) return {
			o: l(i || t(n.name)),
			i: BigInt(n.size),
			u: f
		};
		if (n instanceof Response) {
			const e = n.headers.get("content-disposition"), o = e && e.match(/;\s*filename\*?\s*=\s*(?:UTF-\d+''|)["']?([^;"'\r\n]*)["']?(?:;|$)/i), a = o && o[1] || n.url && new URL(n.url).pathname.split("/").findLast(Boolean), s = a && decodeURIComponent(a), u = r || +n.headers.get("content-length");
			return {
				o: l(i || t(s)),
				i: BigInt(u),
				u: f
			};
		}
		return i = l(i, void 0 !== n || void 0 !== r), "string" == typeof n ? {
			o: i,
			i: BigInt(t(n).length),
			u: f
		} : n instanceof Blob ? {
			o: i,
			i: BigInt(n.size),
			u: f
		} : n instanceof ArrayBuffer || ArrayBuffer.isView(n) ? {
			o: i,
			i: BigInt(n.byteLength),
			u: f
		} : {
			o: i,
			i: d(n, r),
			u: f
		};
	}
	function u(n, e) {
		return void 0 !== e && e > -1 ? 1 : n instanceof Response ? n.headers.has("content-length") && !n.headers.has("content-encoding") : void 0 === n || n instanceof File || n instanceof Blob || "string" == typeof n || n instanceof ArrayBuffer || ArrayBuffer.isView(n);
	}
	function d(n, e) {
		return e > -1 ? BigInt(e) : n ? void 0 : 0n;
	}
	function l(n, e = 1) {
		if (!n || n.every((c) => 47 === c)) throw new Error("The file must have a name.");
		if (e) for (; 47 === n[n.length - 1];) n = n.subarray(0, -1);
		else 47 !== n[n.length - 1] && (n = new Uint8Array([...n, 47]));
		return n;
	}
	var y = new Uint32Array(256);
	for (let n = 0; n < 256; ++n) {
		let e = n;
		for (let n = 0; n < 8; ++n) e = e >>> 1 ^ (1 & e && 0xedb88320);
		y[n] = e;
	}
	function w(n, e = 0) {
		e ^= -1;
		for (let t = 0, o = n.length; t < o; t++) e = e >>> 8 ^ y[255 & e ^ n[t]];
		return (-1 ^ e) >>> 0;
	}
	function p(n, e, t = 0) {
		const o = n.getSeconds() >> 1 | n.getMinutes() << 5 | n.getHours() << 11, r = n.getDate() | n.getMonth() + 1 << 5 | n.getFullYear() - 1980 << 9;
		e.setUint16(t, o, 1), e.setUint16(t + 2, r, 1);
	}
	function B({ o: n, u: e }, t) {
		return 8 * (!e || (t ?? function(n) {
			try {
				g.decode(n);
			} catch {
				return 0;
			}
			return 1;
		}(n)));
	}
	var g = new TextDecoder("utf8", { fatal: 1 });
	function b(t, o = 0, r = 0) {
		const i = n(30);
		return i.setUint32(0, 0x504b0304), i.setUint32(4, (t.l ?? 45) << 24 | 2048 | o), r && i.setUint16(8, 8, 1), p(t.t, i, 10), i.setUint16(26, t.o.length, 1), e(i);
	}
	async function* I(n) {
		let { bytes: e } = n;
		if ("then" in e && (e = await e), e instanceof Uint8Array) yield e, n.m = w(e, 0), n.i = BigInt(e.length);
		else {
			n.i = 0n;
			const t = e.getReader();
			for (;;) {
				const { value: e, done: o } = await t.read();
				if (o) break;
				n.m = w(e, n.m), n.i += BigInt(e.length), yield e;
			}
		}
	}
	async function* v(n) {
		let { bytes: e } = n;
		"then" in e && (e = await e);
		const t = e instanceof Uint8Array ? new ReadableStream({ start(n) {
			n.enqueue(e), n.close();
		} }) : e;
		n.m = 0, n.i = 0n, n.p = 0n;
		const o = t.pipeThrough(new TransformStream({ transform(e, t) {
			n.m = w(e, n.m), n.i += BigInt(e.length), t.enqueue(e);
		} })).pipeThrough(new CompressionStream("deflate-raw")).getReader();
		try {
			for (;;) {
				const { value: e, done: t } = await o.read();
				if (t) break;
				n.p += BigInt(e.length), yield e;
			}
		} finally {
			o.cancel().catch(() => {});
		}
	}
	function h(t, r) {
		const i = n(16 + (r ? 8 : 0));
		i.setUint32(0, 0x504b0708), i.setUint32(4, t.isFile ? t.m : 0, 1);
		const f = t.p ?? t.i;
		return r ? (i.setBigUint64(8, f, 1), i.setBigUint64(16, t.i, 1)) : (i.setUint32(8, o(f), 1), i.setUint32(12, o(t.i), 1)), e(i);
	}
	function S(t, r, i = 0, f = 0, a = 0) {
		const s = n(46);
		s.setUint32(0, 0x504b0102);
		const u = f ? 45 : t.l ?? 45;
		s.setUint32(4, 755171328 | u << 8), s.setUint16(8, 2048 | i), a && s.setUint16(10, 8, 1), p(t.t, s, 12), s.setUint32(16, t.isFile ? t.m : 0, 1);
		const d = !!(16 & f);
		return s.setUint32(20, d ? 0xffffffff : o(t.p ?? t.i), 1), s.setUint32(24, d ? 0xffffffff : o(t.i), 1), s.setUint16(28, t.o.length, 1), s.setUint16(30, f, 1), s.setUint16(40, t.mode | (t.isFile ? 32768 : 16384), 1), s.setUint32(42, d ? 0xffffffff : o(r), 1), e(s);
	}
	function A(t, o, r) {
		const i = n(r);
		return i.setUint16(0, 1, 1), i.setUint16(2, r - 4, 1), 16 & r && (i.setBigUint64(4, t.i, 1), i.setBigUint64(12, t.p ?? t.i, 1)), i.setBigUint64(r - 8, o, 1), e(i);
	}
	function D(n) {
		return (n instanceof Blob ? n.type : n instanceof Response ? n.headers.get("content-type") : "string" == typeof n ? "text/plain" : "") || "";
	}
	var x = /(?!)/, F = /(?:)/;
	function R(n, e) {
		return e.lastIndex = 0, n instanceof File || n instanceof Response ? e.test(D(n)) : void 0 === n.input ? 0 : "boolean" == typeof n.compress ? n.compress : e.test(D(n.input));
	}
	function U(n) {
		return n instanceof File || n instanceof Response ? [[n], [n]] : [[
			n.input,
			n.name,
			n.size
		], [
			n.input,
			n.lastModified,
			n.mode
		]];
	}
	var N = (n) => function(n) {
		let e = BigInt(22), t = 0n, o = 0;
		for (const r of n) {
			if (!r.o) throw new Error("Every file must have a non-empty name.");
			if (void 0 === r.i) throw new Error(`Missing size for file "${new TextDecoder().decode(r.o)}".`);
			const n = r.i >= 4294967295n, i = t >= 4294967295n;
			t += BigInt(46 + r.o.length + (n && 8)) + r.i, e += BigInt(r.o.length + 46 + (12 * i | 28 * n)), o ||= n;
		}
		return (o || t >= 4294967295n) && (e += BigInt(76)), e + t;
	}(function* (n) {
		for (const e of n) yield s(...U(e)[0]);
	}(n));
	function E(n, e = {}) {
		const t = {
			"Content-Type": "application/zip",
			"Content-Disposition": "attachment"
		};
		return ("bigint" == typeof e.length || Number.isInteger(e.length)) && e.length > 0 && (t["Content-Length"] = String(e.length)), e.metadata && (t["Content-Length"] = String(N(e.metadata))), new Response(z(n, e), { headers: t });
	}
	function z(t, a = {}) {
		const d = function(n) {
			return n instanceof RegExp ? n : Array.isArray(n) ? n.length ? new RegExp(n.map((n) => `(?:${"string" == typeof n ? `^${n.trim().replace(/[.*+?^${}()|[\]\\/]/g, (c) => "*" === c ? "[^;]*" : "\\" + c)}\\s*(?:;|$)` : n.source})`).join("|"), "i") : x : n ? F : x;
		}(a.compress);
		if (d !== x) {
			if (a.length || a.metadata) throw new Error("The length of a compressed archive can't be predicted.");
			new CompressionStream("deflate-raw");
		}
		const l = function(n, e) {
			const t = n[Symbol.iterator in n ? Symbol.iterator : Symbol.asyncIterator]();
			return {
				async next() {
					const n = await t.next();
					if (n.done) return n;
					const [o, r] = U(n.value);
					return {
						done: 0,
						value: Object.assign(i(...r), s(...o), {
							B: u(o[0], o[2]),
							I: !!e && R(n.value, e)
						})
					};
				},
				throw: t.throw?.bind(t),
				[Symbol.asyncIterator]() {
					return this;
				}
			};
		}(t, a.length || a.metadata ? void 0 : d);
		return f(async function* (t, i) {
			const f = [];
			let a = 0n, s = 0n, u = 0;
			for await (const n of t) {
				const e = B(n, i.buffersAreUTF8), t = !!n.I;
				n.l = n.B && n.i < 4292870144n ? 20 : 45, yield b(n, e, t), yield new Uint8Array(n.o), n.isFile && (yield* t ? v(n) : I(n));
				const o = n.p ?? n.i, r = n.i >= 4294967295n || o >= 4294967295n, d = 12 * (a >= 4294967295n) | 28 * r;
				yield h(n, r), f.push(S(n, a, e, d, t)), f.push(n.o), d && f.push(A(n, a, d)), r && (a += 8n), s++, a += BigInt(46 + n.o.length) + o, u ||= r;
			}
			let d = 0n;
			for (const n of f) yield n, d += BigInt(n.length);
			if (u || a >= 4294967295n) {
				const t = n(76);
				t.setUint32(0, 0x504b0606), t.setBigUint64(4, BigInt(44), 1), t.setUint32(12, 755182848), t.setBigUint64(24, s, 1), t.setBigUint64(32, s, 1), t.setBigUint64(40, d, 1), t.setBigUint64(48, a, 1), t.setUint32(56, 0x504b0607), t.setBigUint64(64, a + d, 1), t.setUint32(72, 1, 1), yield e(t);
			}
			const l = n(22);
			l.setUint32(0, 0x504b0506), l.setUint16(8, r(s), 1), l.setUint16(10, r(s), 1), l.setUint32(12, o(d), 1), l.setUint32(16, o(a), 1), yield e(l);
		}(l, a), l);
	}
	var ROOM = {
		checkbox: 36,
		button: 24
	};
	function initiateDownload(blob, filename, doc = document) {
		const url = URL.createObjectURL(blob);
		const anchor = doc.createElement("a");
		try {
			anchor.href = url;
			anchor.download = filename;
			anchor.style.display = "none";
			doc.body.appendChild(anchor);
			anchor.click();
		} finally {
			anchor.remove();
			setTimeout(() => URL.revokeObjectURL(url), 100);
		}
	}
	var BatchDownloadManager = class {
		adapter;
		services;
		startKey;
		rows = new Map();
		selected = new Set();
		panel = null;
		selectAll = null;
		button = null;
		observer = null;
		timer;
		generation = 0;
		destroyed = false;
		running = false;
		refreshPromise = null;
		refreshAgain = false;
		abort = new AbortController();
		constructor(adapter, services = {}) {
			this.adapter = adapter;
			const doc = services.document ?? document;
			this.startKey = adapter.pageKey;
			this.services = {
				document: doc,
				history: getDownloadHistory,
				saveHistory: (items, site, active) => markManyAsDownloaded(items, site, "batch", active),
				note: () => "",
				zip: (files) => E(files).blob(),
				download: (blob, filename) => initiateDownload(blob, filename, doc),
				delay: async () => void 0,
				notify: (message) => {
					GM.notification({
						title: "Markify Batch Download",
						text: message,
						timeout: 5e3
					});
				},
				...services
			};
		}
		active(generation = this.generation) {
			return !this.destroyed && generation === this.generation && this.adapter.pageKey === this.startKey;
		}
		initializeUI() {
			if (!this.active() || !this.adapter.isListingPage() || this.panel) return;
			this.createPanel();
			const Observer = this.services.document.defaultView?.MutationObserver;
			if (Observer) {
				this.observer = new Observer((mutations) => {
					const owned = (node) => {
						return !!(node.nodeType === 1 ? node : node.parentElement)?.closest("[data-markify-owned]");
					};
					if (mutations.every((m) => owned(m.target) || m.type === "childList" && [...m.addedNodes, ...m.removedNodes].every(owned))) return;
					clearTimeout(this.timer);
					this.timer = setTimeout(() => {
						this.refresh().catch((error) => this.report(error));
					}, this.adapter.debounceMs);
				});
				this.observer.observe(this.services.document.body, {
					childList: true,
					subtree: true,
					attributes: true,
					characterData: true,
					attributeFilter: [
						"href",
						"data-sentry-component",
						"aria-busy"
					]
				});
			}
			this.refresh().catch((error) => this.report(error));
		}
		refresh() {
			if (!this.active()) return Promise.resolve();
			this.refreshAgain = true;
			if (this.refreshPromise) return this.refreshPromise;
			this.refreshPromise = this.reconcile().finally(() => {
				this.refreshPromise = null;
			});
			return this.refreshPromise;
		}
		async reconcile() {
			const generation = this.generation;
			while (this.refreshAgain && this.active(generation)) {
				this.refreshAgain = false;
				const discovered = this.adapter.extractRows();
				const [records] = await Promise.all([
					this.services.history(),
					this.services.marks?.prepare(),
					this.services.hiding?.prepare(discovered)
				]);
				if (!this.active(generation)) return;
				const current = new Map(discovered.filter((row) => row.element.isConnected).map((row) => [row.id, row]));
				for (const [id, owned] of this.rows) {
					if (current.get(id)?.element !== owned.row.element || !owned.wrapper.isConnected) {
						this.detach(owned);
						this.rows.delete(id);
					}
					if (!current.has(id)) this.selected.delete(id);
				}
				for (const row of current.values()) {
					const owned = this.rows.get(row.id) ?? this.attach(row);
					owned.row = row;
					this.rows.set(row.id, owned);
					this.indicate(owned, records.find((entry) => entry.site === this.adapter.siteId && entry.id === row.id));
					this.services.marks?.place(owned.wrapper, row.id);
					owned.visible = this.services.hiding?.place(row, owned.host, owned.wrapper) ?? true;
					if (!owned.visible) this.selected.delete(row.id);
				}
				const { hiding } = this.services;
				if (hiding?.update()) this.panel?.append(hiding.control);
				else hiding?.control.remove();
				this.updateControls();
			}
		}
		attach(row) {
			const doc = this.services.document;
			const wrapper = doc.createElement("div");
			wrapper.className = "markify-checkbox-wrapper";
			wrapper.dataset.markifyOwned = "row";
			wrapper.style.cssText = "position:absolute;left:8px;top:50%;transform:translateY(-50%);z-index:20;display:grid;grid-template-columns:min-content min-content;align-items:center;pointer-events:auto;";
			const checkbox = doc.createElement("input");
			checkbox.type = "checkbox";
			checkbox.className = "markify-batch-checkbox";
			checkbox.dataset.itemId = row.id;
			checkbox.setAttribute("aria-label", `Select ${row.title}`);
			checkbox.style.cssText = "width:18px;height:18px;margin:0;cursor:pointer;";
			checkbox.checked = this.selected.has(row.id);
			for (const event of [
				"click",
				"pointerdown",
				"keydown"
			]) wrapper.addEventListener(event, (e) => e.stopPropagation());
			if (row.link === row.element) wrapper.addEventListener("click", (e) => {
				e.preventDefault();
				if (e.target !== checkbox) return;
				const next = checkbox.checked;
				setTimeout(() => {
					checkbox.checked = next;
					checkbox.dispatchEvent(new Event("change"));
				});
			});
			checkbox.addEventListener("change", (e) => {
				e.stopPropagation();
				if (this.running || !this.active()) {
					checkbox.checked = this.selected.has(row.id);
					return;
				}
				if (checkbox.checked) this.selected.add(row.id);
				else this.selected.delete(row.id);
				this.updateControls();
			});
			wrapper.appendChild(checkbox);
			const host = row.element.tagName === "TR" ? row.link.closest("td, th") ?? row.element : row.element;
			const owned = {
				host,
				row,
				wrapper,
				checkbox,
				position: host.style.position,
				padding: host.style.paddingLeft,
				visible: true
			};
			const padding = Number.parseFloat(doc.defaultView?.getComputedStyle?.(host).paddingLeft ?? "") || 0;
			host.style.position = "relative";
			host.style.paddingLeft = `${padding + ROOM.checkbox + (this.services.hiding ? ROOM.button : 0)}px`;
			host.appendChild(wrapper);
			return owned;
		}
		indicate({ row, wrapper }, record) {
			const existing = wrapper.querySelector(".markify-history-indicator");
			if (!record) {
				existing?.remove();
				return;
			}
			const changed = !!(row.activity && record.downloadedAt && Date.parse(row.activity) > Date.parse(record.downloadedAt)) || !!record.downloadedAt && updateStatus(record).changed;
			const status = changed ? "updated" : "downloaded";
			if (existing?.dataset.markifyStatus === status) return;
			const indicator = existing ?? this.services.document.createElement("span");
			indicator.className = "markify-history-indicator";
			indicator.dataset.markifyStatus = status;
			indicator.textContent = changed ? "✓↻" : "✓";
			indicator.title = changed ? "Downloaded; updated since" : "Already downloaded";
			indicator.style.cssText = `color:${changed ? "#f59e0b" : "#22c55e"};margin-left:4px;grid-area:var(--markify-saved, 1/2);`;
			if (!existing) wrapper.appendChild(indicator);
		}
		detach(owned) {
			this.services.hiding?.release(owned.row, owned.host);
			owned.wrapper.remove();
			owned.host.style.position = owned.position;
			owned.host.style.paddingLeft = owned.padding;
		}
		destroy() {
			if (this.destroyed) return;
			this.destroyed = true;
			this.generation++;
			this.abort.abort();
			this.observer?.disconnect();
			clearTimeout(this.timer);
			this.services.marks?.clear();
			this.services.hiding?.clear();
			for (const owned of this.rows.values()) this.detach(owned);
			this.rows.clear();
			this.selected.clear();
			this.panel?.remove();
			this.panel = this.button = this.selectAll = null;
		}
		createPanel() {
			const doc = this.services.document;
			this.panel = doc.createElement("div");
			this.panel.id = "markify-batch-panel";
			this.panel.dataset.markifyOwned = "panel";
			this.panel.style.cssText = "position:fixed;bottom:80px;right:20px;z-index:10001;background:#1e1e2e;color:#cdd6f4;border-radius:12px;padding:16px 20px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;box-sizing:border-box;max-width:calc(100vw - 40px);";
			this.selectAll = doc.createElement("input");
			this.selectAll.type = "checkbox";
			this.selectAll.id = "markify-select-all";
			this.selectAll.addEventListener("change", () => {
				if (this.running || !this.active()) return;
				this.selected.clear();
				if (this.selectAll?.checked) for (const id of this.visible()) this.selected.add(id);
				this.updateControls();
			});
			const label = doc.createElement("label");
			label.htmlFor = this.selectAll.id;
			label.textContent = "Select All";
			this.button = doc.createElement("button");
			this.button.style.cssText = "background:#7c3aed;color:white;border:0;border-radius:8px;padding:10px 18px;";
			this.button.addEventListener("click", () => {
				this.downloadSelected();
			});
			this.panel.append(this.selectAll, label, this.button);
			doc.body.append(this.panel);
			this.updateControls();
		}
		visible() {
			return [...this.rows].filter(([, owned]) => owned.visible).map(([id]) => id);
		}
		updateControls() {
			if (this.button) {
				if (!this.running) this.button.textContent = `📥 Download Selected (${this.selected.size})`;
				this.button.disabled = this.running || !this.selected.size || !this.active();
			}
			if (this.selectAll) {
				const visible = this.visible().length;
				this.selectAll.checked = visible > 0 && this.selected.size === visible;
				this.selectAll.indeterminate = this.selected.size > 0 && this.selected.size < visible;
				this.selectAll.disabled = this.running || !visible;
			}
			for (const [id, owned] of this.rows) {
				owned.checkbox.checked = this.selected.has(id);
				owned.checkbox.disabled = this.running;
			}
		}
		report(error) {
			if (this.active()) this.services.notify(error instanceof Error ? error.message : String(error));
		}
		async downloadSelected() {
			if (this.running || !this.active()) return;
			const items = this.adapter.extractRows().filter((row) => this.selected.has(row.id)).map(({ id, title, url }) => Object.freeze({
				id,
				title,
				url
			}));
			if (!items.length) return;
			this.running = true;
			this.updateControls();
			const generation = this.generation;
			const active = () => this.active(generation);
			const filenames = { ...this.adapter.filename };
			const successful = [];
			const failures = [];
			try {
				const context = { ...await this.adapter.getFilenameContext() };
				if (!active()) return;
				const files = [];
				const usedNames = new Set();
				for (const [index, item] of items.entries()) {
					if (!active()) return;
					if (this.button) this.button.textContent = `Processing ${index + 1}/${items.length}`;
					try {
						const markdown = await this.adapter.fetchItem(item.id, (message) => {
							if (active() && this.button) this.button.textContent = message;
						}, this.abort.signal, item);
						if (!active()) return;
						if (!markdown?.trim()) throw new Error("No complete content returned");
						const base = applyFilenameTemplate(filenames.batch_item, {
							...context,
							id: item.id,
							title: item.title,
							index: String(index + 1).padStart(3, "0")
						});
						let name = `${base}.md`;
						let suffix = 1;
						while (usedNames.has(name.toLowerCase())) name = `${base} [${item.id}${suffix++ > 1 ? `-${suffix - 1}` : ""}].md`;
						usedNames.add(name.toLowerCase());
						files.push({
							name,
							input: markdown
						});
						successful.push(item);
					} catch (error) {
						if (!active()) return;
						failures.push(`${item.title}: ${error instanceof Error ? error.message : String(error)}`);
						if (stopsBatch(error)) break;
					}
					if (index < items.length - 1) await this.services.delay(this.abort.signal);
				}
				if (!active()) return;
				if (!files.length) {
					this.services.notify(`No files downloaded. ${failures.join("; ")}`);
					return;
				}
				const blob = await this.services.zip(files);
				if (!active()) return;
				this.services.download(blob, `${applyFilenameTemplate(filenames.batch, context)}.zip`);
				if (!active()) return;
				try {
					await this.services.saveHistory(successful, this.adapter.siteId, active);
					this.refresh();
				} catch (error) {
					if (active()) this.services.notify(`ZIP download started, but history could not be saved: ${error instanceof Error ? error.message : String(error)}`);
				}
				if (!active()) return;
				for (const item of successful) this.selected.delete(item.id);
				this.services.notify(`Download started for ${successful.length}/${items.length} items.${failures.length ? ` ${failures.length} failed and remain selected. ${failures.join("; ")}` : ""}${this.services.note(successful)}`);
			} catch (error) {
				this.report(error);
			} finally {
				this.running = false;
				if (active()) this.updateControls();
			}
		}
	};
	var HEADINGS = ["main h1", "h1"];
	var ThreadMark = class {
		options;
		pollMs;
		node;
		timer;
		constructor(options, pollMs) {
			this.options = options;
			this.pollMs = pollMs;
		}
		show(state) {
			const node = this.node ??= this.options.document.createElement("span");
			node.dataset.markifyOwned = "history";
			node.dataset.markifyStatus = state.status;
			node.textContent = state.text;
			node.title = state.title;
			node.style.cssText = `color:${state.color};font-size:${this.options.fontSize};margin-right:6px;font-weight:bold;`;
			this.place();
			this.timer ??= setInterval(() => this.place(), this.pollMs);
		}
		clear() {
			clearInterval(this.timer);
			this.timer = void 0;
			this.node?.remove();
			this.node = void 0;
		}
		place() {
			if (!this.node) return;
			const { document, selectors, fallback } = this.options;
			for (const selector of [...selectors.length ? selectors : HEADINGS, fallback]) {
				const found = document.querySelector(selector);
				if (!found) continue;
				const host = found.closest("h1") ?? found;
				if (this.node.parentElement !== host) host.insertBefore(this.node, host.firstChild);
				return;
			}
			this.node.remove();
		}
	};
	var AGENT_API_STORAGE_KEY = "markify_agent_api_v1";
	var AGENT_CLIENT = Symbol("markify.client");
	function normalizeAgentSettings(value) {
		const sites = {};
		const raw = value?.sites;
		if (raw && typeof raw === "object") {
			for (const [site, entry] of Object.entries(raw)) if (typeof entry?.token === "string" && entry.token.length >= 32) sites[site] = {
				token: entry.token,
				createdAt: String(entry.createdAt ?? "")
			};
		}
		return { sites };
	}
	function newAgentToken(random = (bytes) => crypto.getRandomValues(bytes)) {
		return `mfy_${Array.from(random(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
	}
	function sameToken(given, expected) {
		let diff = given.length ^ expected.length;
		for (let index = 0; index < expected.length; index++) diff |= (given.charCodeAt(index) || 0) ^ expected.charCodeAt(index);
		return diff === 0;
	}
	function savedEntry(target, profile, saved) {
		if (!saved.size) return void 0;
		let resolved;
		try {
			resolved = resolveTarget(target, profile, "");
		} catch {
			return;
		}
		const entry = saved.get(resolved.id);
		return entry && {
			ok: true,
			skipped: true,
			site: profile.site.id,
			id: resolved.id,
			url: resolved.url,
			title: entry.title,
			downloadedAt: entry.downloadedAt
		};
	}
	var tokenSchema = {
		type: "string",
		description: "Secret token from the Markify menu (🤖 AI Console API)"
	};
	var targetSchema = { oneOf: [{
		type: "string",
		description: "Thread URL on this site, or a numeric thread id"
	}, {
		type: "integer",
		minimum: 1
	}] };
	var AgentApiError = class extends Error {
		code;
		constructor(code, message) {
			super(message);
			this.code = code;
			this.name = "AgentApiError";
		}
	};
	function errorOf(error) {
		if (error instanceof AgentApiError) return {
			code: error.code,
			message: error.message
		};
		return {
			code: typeof error?.code === "string" ? error.code : error?.name === "AbortError" ? "ABORTED" : "EXPORT_FAILED",
			message: error instanceof Error ? error.message : String(error)
		};
	}
	function resolveTarget(target, profile, currentUrl) {
		let url;
		if (target === void 0 || target === null || target === "") url = currentUrl;
		else if (typeof target === "number" && Number.isInteger(target) && target > 0 || typeof target === "string" && /^\d+$/.test(target)) {
			const template = profile.metadata?.source_url;
			if (!template) throw new AgentApiError("INVALID_TARGET", `${profile.site.name} has no thread URL template; pass a full URL`);
			url = interpolate(template, {
				base_url: profile.site.base_url,
				thread_id: String(target),
				topic_id: String(target)
			});
		} else if (typeof target === "string") url = target;
		else throw new AgentApiError("INVALID_TARGET", "Target must be a thread URL or a numeric thread id");
		let route;
		try {
			route = classifyRoute(url, profile);
		} catch {
			route = null;
		}
		if (route?.kind !== "thread" || !route.id) throw new AgentApiError("INVALID_TARGET", target === void 0 || target === null || target === "" ? "This page is not a thread; pass a thread id or URL" : `Not a ${profile.site.name} thread: ${String(target)}`);
		return {
			url,
			id: route.id
		};
	}
	function createAgentApi(host) {
		let queue = Promise.resolve();
		const serial = (task) => {
			const next = queue.catch(() => void 0).then(task);
			queue = next;
			return next;
		};
		const site = () => {
			const profile = host.profile();
			if (!profile) throw new AgentApiError("UNSUPPORTED_SITE", "Markify has no enabled profile for this site");
			return profile;
		};
		async function exportOne(target, options = {}) {
			let profile;
			let resolved;
			try {
				profile = site();
				resolved = resolveTarget(target, profile, host.location());
				const outcome = await host.exportThread(resolved.url, {
					title: options.title,
					download: options.download === true
				});
				return {
					ok: true,
					site: profile.site.id,
					id: resolved.id,
					url: resolved.url,
					...outcome
				};
			} catch (error) {
				return {
					ok: false,
					site: profile?.site.id ?? "unknown",
					id: resolved?.id,
					url: resolved?.url,
					error: errorOf(error)
				};
			}
		}
		const commands = [
			{
				name: "status",
				description: "Where the browser is: site, page kind (thread, listing, entry) and thread id, plus the API version and, where the site has it, watch mode: on or off, and what its last round saved or why it stopped.",
				input: {
					type: "object",
					properties: {},
					additionalProperties: false
				},
				async run() {
					const profile = host.profile();
					let route = null;
					try {
						route = profile ? classifyRoute(host.location(), profile) : null;
					} catch {}
					return {
						version: host.version,
						url: host.location(),
						site: profile ? {
							id: profile.site.id,
							name: profile.site.name
						} : null,
						page: route ? {
							kind: route.kind,
							route: route.name,
							id: route.id ?? null
						} : null,
						watch: profile ? await host.watch() : null
					};
				}
			},
			{
				name: "export",
				description: "Convert one thread to Markdown (with frontmatter and comments) using the logged-in session. Defaults to the current thread page. Returns the Markdown; only downloads a file when download is true.",
				input: {
					type: "object",
					properties: {
						target: targetSchema,
						download: {
							type: "boolean",
							default: false,
							description: "Also save the .md file and record it in download history"
						},
						title: {
							type: "string",
							description: "Title to use when the site API has none and the thread is not the open page"
						}
					},
					additionalProperties: false
				},
				run: (args) => serial(() => exportOne(args.target, {
					download: args.download,
					title: typeof args.title === "string" ? args.title : void 0
				}))
			},
			{
				name: "list",
				description: "Threads shown on the current listing page (feed, category, tag, search, latest), with whether each was downloaded before and, where Markify reads them, whether the user has replied in it. Threads the user hid, by hand or by a rule, are included with `hidden` saying why; leave them out unless asked for them.",
				input: {
					type: "object",
					properties: {},
					additionalProperties: false
				},
				async run() {
					const profile = site();
					const items = await host.listRows();
					if (!items) throw new AgentApiError("NOT_A_LISTING", "This page is not a listing; open a feed, category, tag or search page");
					return {
						site: profile.site.id,
						url: host.location(),
						items
					};
				}
			},
			{
				name: "exportMany",
				description: `Convert several threads (at most 50) one after another with the site's pause between them. Threads already in the download history are skipped without a request (refetch: true exports them again; refetch: "changed" asks for their state and exports the ones with new activity), so calling it with the same list resumes a batch. Returns one result per target, in order; a failed thread does not stop the rest, but a rate limit or human check does: \`stopped\` then says why and which targets remain. With zip true, also downloads a ZIP of the successes.`,
				input: {
					type: "object",
					properties: {
						targets: {
							type: "array",
							items: targetSchema,
							minItems: 1,
							maxItems: 50
						},
						zip: {
							type: "boolean",
							default: false,
							description: "Also download a ZIP of the successful exports and record them in history"
						},
						refetch: {
							enum: [
								false,
								true,
								"changed"
							],
							default: false,
							description: "Export threads that are already in the download history again: all of them, or only the ones with new activity (one light request each)"
						},
						markdown: {
							type: "boolean",
							default: true,
							description: "Return the Markdown of each thread; false returns only names, metadata and reports (use it with zip)"
						}
					},
					required: ["targets"],
					additionalProperties: false
				},
				run: (args) => serial(async () => {
					const targets = args.targets;
					if (!Array.isArray(targets) || !targets.length) throw new AgentApiError("INVALID_TARGET", "targets must be a non-empty array");
					if (targets.length > 50) throw new AgentApiError("TOO_MANY", `At most 50 targets per call`);
					const titles = new Map((await host.listRows().catch(() => null) ?? []).map((item) => [item.id, item.title]));
					const profile = site();
					const saved = new Map(args.refetch === true ? [] : (await host.history(profile.site.id)).map((entry) => [entry.id, entry]));
					const results = [];
					let stopped;
					let asked = false;
					for (const [index, target] of targets.entries()) {
						const done = savedEntry(target, profile, saved);
						if (done && args.refetch !== "changed") {
							results.push(done);
							continue;
						}
						if (asked) await host.delay();
						asked = true;
						if (done?.ok) {
							try {
								if (!await host.changed(done.id)) {
									results.push(done);
									continue;
								}
							} catch (error) {
								const failure = errorOf(error);
								results.push({
									ok: false,
									site: done.site,
									id: done.id,
									url: done.url,
									error: failure
								});
								if (!stopsBatch(failure)) continue;
								stopped = {
									...failure,
									remaining: targets.slice(index)
								};
								break;
							}
							await host.delay();
						}
						const id = typeof target === "number" || /^\d+$/.test(String(target)) ? String(target) : void 0;
						const result = await exportOne(target, { title: id ? titles.get(id) : void 0 });
						results.push(result);
						if (!result.ok && stopsBatch(result.error)) {
							stopped = {
								...result.error,
								remaining: targets.slice(index)
							};
							break;
						}
					}
					const exported = results.filter((result) => result.ok && !("skipped" in result));
					const zip = args.zip && exported.length ? await host.downloadZip(exported.map(({ id, title, markdown, metadata }) => ({
						id,
						title,
						markdown,
						metadata
					}))) : void 0;
					return {
						results: args.markdown === false ? results.map((result) => "markdown" in result ? {
							...result,
							markdown: void 0
						} : result) : results,
						...zip ? { zip } : {},
						...stopped ? { stopped } : {}
					};
				})
			},
			{
				name: "history",
				description: "Threads of the current site already downloaded with Markify (read-only).",
				input: {
					type: "object",
					properties: {},
					additionalProperties: false
				},
				async run() {
					const profile = site();
					return {
						site: profile.site.id,
						items: await host.history(profile.site.id)
					};
				}
			},
			{
				name: "replies",
				description: "The user's own replies on this site, newest first: thread id, date, the beginning of the text and a link. Makes no request: it is what was read when a listing was last opened (`checkedAt`).",
				input: {
					type: "object",
					properties: {},
					additionalProperties: false
				},
				async run() {
					const profile = site();
					const known = await host.replies();
					if (!known) throw new AgentApiError("NOT_AVAILABLE", `Markify does not read your own replies on ${profile.site.name}, or it is turned off`);
					return {
						site: profile.site.id,
						...known
					};
				}
			}
		];
		let failures = 0;
		async function authorize(token) {
			if (failures >= 5) throw new AgentApiError("LOCKED", "Too many wrong tokens; reload the page and copy the token from the Markify menu");
			const profile = site();
			const expected = await host.token(profile.site.id);
			if (!expected) throw new AgentApiError("DISABLED", `The AI console API is off for ${profile.site.name}; enable it from the Markify menu (🤖 AI Console API)`);
			if (typeof token !== "string" || !sameToken(token, expected)) {
				failures++;
				throw new AgentApiError("UNAUTHORIZED", "Wrong or revoked token; copy the current one from the Markify menu (🤖 AI Console API)");
			}
		}
		const help = () => ({
			name: "markify",
			version: host.version,
			usage: "The user copies a token from the Markify menu (🤖 AI Console API). Then: const m = await markify.connect(token); await m.export() on a thread page, or await m.exportMany((await m.list()).items.slice(0, 5).map(i => i.id)). Every command returns a Promise of plain JSON.",
			commands: commands.map((command) => ({
				name: command.name,
				description: command.description,
				input: command.input
			})),
			errors: [
				"DISABLED",
				"UNAUTHORIZED",
				"LOCKED",
				"UNSUPPORTED_SITE",
				"INVALID_TARGET",
				"NOT_A_LISTING",
				"NOT_AVAILABLE",
				"TOO_MANY",
				"ACCESS_DENIED",
				"RATE_LIMITED",
				"CHALLENGE",
				"HTTP_ERROR",
				"TIMEOUT",
				"REPEATED_PAGE",
				"PAGE_LIMIT",
				"EXPORT_FAILED"
			]
		});
		async function call(token, name, args = {}) {
			await authorize(token);
			const command = commands.find((entry) => entry.name === name);
			if (!command) throw new AgentApiError("UNKNOWN_COMMAND", `No command ${name}`);
			return command.run(args);
		}
		const client = (token) => ({
			[AGENT_CLIENT]: true,
			help: async () => help(),
			status: () => call(token, "status"),
			export: (target, options = {}) => call(token, "export", {
				...options,
				target
			}),
			list: () => call(token, "list"),
			exportMany: (targets, options = {}) => call(token, "exportMany", {
				...options,
				targets
			}),
			history: () => call(token, "history"),
			replies: () => call(token, "replies")
		});
		return {
			help,
			commands,
			call,
			resetLock: () => {
				failures = 0;
			},
			root: {
				help: async () => help(),
				connect: async (token) => {
					await authorize(token);
					return client(token);
				}
			}
		};
	}
	var plain = (value) => value === void 0 ? value : JSON.parse(JSON.stringify(value));
	function installAgentApi(target, api, scope = globalThis) {
		const exportFunction = typeof scope.exportFunction === "function" ? scope.exportFunction : void 0;
		const cloneInto = typeof scope.cloneInto === "function" ? scope.cloneInto : void 0;
		const pageWindow = target.wrappedJSObject ?? target;
		const toPage = (value) => cloneInto ? cloneInto(value, target) : value;
		const expose = (methods) => {
			const object = exportFunction ? new target.Object() : {};
			for (const [name, method] of Object.entries(methods)) {
				const call = (...args) => {
					const result = Promise.resolve().then(() => method(...args.map(plain))).then((value) => value?.[AGENT_CLIENT] ? expose(value) : toPage(plain(value)), (error) => {
						throw toPage(plain(errorOf(error)));
					});
					if (!exportFunction) return result;
					return new target.Promise(exportFunction((resolve, reject) => {
						result.then(resolve, reject);
					}, target));
				};
				if (exportFunction) exportFunction(call, object, { defineAs: name });
				else object[name] = call;
			}
			if (!exportFunction) Object.freeze(object);
			return object;
		};
		try {
			Object.defineProperty(pageWindow, "markify", {
				value: expose(api.root),
				configurable: false,
				enumerable: false,
				writable: false
			});
		} catch (error) {
			console.warn("[Markify] This page already defines window.markify; the AI console API is unavailable here", error);
			return false;
		}
		const modelContext = target.navigator?.modelContext;
		if (typeof modelContext?.registerTool === "function") for (const command of api.commands) try {
			modelContext.registerTool({
				name: `markify_${command.name}`,
				description: command.description,
				inputSchema: {
					...command.input,
					properties: {
						token: tokenSchema,
						...command.input.properties
					},
					required: ["token", ...command.input.required ?? []]
				},
				execute: async (input) => {
					const { token, ...args } = plain(input ?? {});
					let text;
					try {
						text = JSON.stringify(await api.call(token, command.name, args));
					} catch (error) {
						text = JSON.stringify({
							ok: false,
							error: errorOf(error)
						});
					}
					return { content: [{
						type: "text",
						text
					}] };
				}
			});
		} catch (error) {
			console.warn("[Markify] WebMCP tool registration failed", command.name, error);
		}
		return true;
	}
	var REPLIES_STORAGE_KEY = "markify_replies_v1";
	function repliesDue(state, config, now) {
		if (!state.checkedAt) return true;
		if (!state.error && state.basis !== basisOf(config)) return true;
		const minutes = state.error && stopsBatch(state.error) ? config.retry_minutes : config.refresh_minutes;
		return now - Date.parse(state.checkedAt) >= minutes * 6e4;
	}
	var basisOf = (config) => `${config.max_pages} pages, ${config.excerpt_length} characters`;
	function mergeReplies(known, read) {
		const oldest = read.at(-1)?.date;
		if (!oldest) return [];
		const ids = new Set(read.map((reply) => reply.id));
		return [...read, ...known.filter((reply) => reply.date <= oldest && !ids.has(reply.id))];
	}
	async function refreshReplies(profile, host) {
		const state = await host.load();
		const checkedAt = new Date(host.now()).toISOString();
		await host.store({
			...state,
			checkedAt
		});
		try {
			const basis = basisOf(profile.replies);
			const usable = state.basis === basis ? state.replies : [];
			const answer = await fetchOwnReplies(host.fetcher, profile, {
				account: state.account,
				ids: new Set(usable.map((reply) => reply.id))
			});
			const known = answer.account === state.account ? usable : [];
			await host.store(answer.signedOut ? {
				checkedAt,
				basis,
				replies: []
			} : {
				checkedAt,
				basis,
				account: answer.account,
				replies: mergeReplies(known, answer.replies)
			});
			return true;
		} catch (error) {
			const code = String(error.code ?? "FAILED");
			const message = error instanceof Error ? error.message : String(error);
			logger.info(`Own replies not read: ${message}`);
			await host.store({
				...state,
				checkedAt,
				error: {
					code,
					message
				}
			});
			return false;
		}
	}
	function repliesByThread(replies) {
		const threads = new Map();
		for (const reply of replies) threads.set(reply.threadId, [...threads.get(reply.threadId) ?? [], reply]);
		return threads;
	}
	var MARK = "markify-reply-indicator";
	var GAP = 6;
	var L$1 = {
		title: (count) => count === 1 ? t$1("You replied here", "你回复过这个帖子") : t$1(`You replied here ${count} times`, `你在这个帖子回复过 ${count} 次`),
		open: t$1("Open", "查看"),
		openHint: t$1("Open this reply in a new tab", "在新标签页打开这条回复"),
		noText: t$1("(no text)", "（没有文字）"),
		more: (count) => t$1(`${count} earlier`, `还有更早的 ${count} 条`)
	};
	var ReplyMarks = class {
		options;
		threads = new Map();
		card;
		returning = false;
		timer;
		constructor(options) {
			this.options = options;
		}
		async prepare() {
			this.threads = await this.options.load();
			if (this.card && !this.card.anchor.isConnected) this.close();
		}
		place(wrapper, threadId) {
			const replies = this.threads.get(threadId);
			const existing = wrapper.querySelector(`.${MARK}`);
			if (!replies?.length) {
				if (existing && this.card?.anchor === existing) this.close();
				existing?.remove();
				return;
			}
			const mark = existing ?? this.create(threadId);
			mark.textContent = replies.length > 1 ? `${this.options.config.icon}${replies.length}` : this.options.config.icon;
			mark.setAttribute("aria-label", L$1.title(replies.length));
			if (existing) return;
			wrapper.appendChild(mark);
		}
		clear() {
			clearTimeout(this.timer);
			this.close();
		}
		create(threadId) {
			const mark = this.options.document.createElement("button");
			mark.type = "button";
			mark.className = MARK;
			mark.setAttribute("aria-haspopup", "dialog");
			mark.setAttribute("aria-expanded", "false");
			mark.style.cssText = `grid-area:var(--markify-replied, 2/1/auto/-1);justify-self:start;appearance:none;background:none;border:0;border-radius:4px;box-shadow:none;margin:0;padding:2px 0;min-width:24px;min-height:24px;color:inherit;font:600 12px/1.2 ${this.options.fontFamily};text-align:left;white-space:nowrap;cursor:pointer;`;
			mark.addEventListener("pointerenter", (event) => {
				if (event.pointerType !== "touch") this.later(() => this.open(mark, threadId), this.options.look.open_delay_ms);
			});
			mark.addEventListener("pointerleave", (event) => {
				if (event.pointerType !== "touch") this.leave();
			});
			mark.addEventListener("focus", () => {
				if (!this.returning && mark.matches(":focus-visible")) this.open(mark, threadId);
			});
			mark.addEventListener("blur", () => this.leave());
			mark.addEventListener("click", (event) => {
				event.preventDefault();
				clearTimeout(this.timer);
				if (this.card?.anchor === mark && this.card.pinned) {
					this.close();
					return;
				}
				this.open(mark, threadId);
				if (!this.card) return;
				this.card.pinned = true;
				if (event.detail === 0) this.card.host.shadowRoot.querySelector("a")?.focus();
			});
			return mark;
		}
		later(action, delay) {
			clearTimeout(this.timer);
			this.timer = setTimeout(action, delay);
		}
		leave() {
			this.later(() => {
				if (this.card && !this.card.pinned) this.close();
			}, this.options.look.close_delay_ms);
		}
		open(anchor, threadId) {
			clearTimeout(this.timer);
			if (this.card?.anchor === anchor) return;
			this.close();
			const replies = this.threads.get(threadId);
			if (!replies?.length || !anchor.isConnected) return;
			const { document } = this.options;
			const host = document.createElement("div");
			host.id = "markify-reply-card";
			host.dataset.markifyOwned = "reply-card";
			host.attachShadow({ mode: "open" }).append(this.style(), this.content(replies));
			document.body.appendChild(host);
			anchor.setAttribute("aria-expanded", "true");
			const inside = (event) => event.composedPath().some((node) => node === host || node === anchor);
			const onPointer = (event) => {
				if (!inside(event)) this.close();
			};
			const onKey = (event) => {
				if (event.key !== "Escape") return;
				event.stopPropagation();
				this.close();
				this.returning = true;
				anchor.focus();
				this.returning = false;
			};
			const place = () => this.position(host, anchor);
			const view = document.defaultView;
			document.addEventListener("pointerdown", onPointer, true);
			document.addEventListener("keydown", onKey, true);
			view.addEventListener("scroll", place, {
				capture: true,
				passive: true
			});
			view.addEventListener("resize", place);
			host.addEventListener("pointerenter", () => clearTimeout(this.timer));
			host.addEventListener("pointerleave", (event) => {
				if (event.pointerType !== "touch") this.leave();
			});
			host.addEventListener("focusin", () => clearTimeout(this.timer));
			host.addEventListener("focusout", () => {
				if (this.card) {
					this.card.pinned = false;
					this.leave();
				}
			});
			this.card = {
				host,
				anchor,
				pinned: false,
				stop: () => {
					document.removeEventListener("pointerdown", onPointer, true);
					document.removeEventListener("keydown", onKey, true);
					view.removeEventListener("scroll", place, true);
					view.removeEventListener("resize", place);
				}
			};
			place();
		}
		close() {
			const card = this.card;
			if (!card) return;
			this.card = void 0;
			card.stop();
			card.host.remove();
			card.anchor.setAttribute("aria-expanded", "false");
		}
		position(host, anchor) {
			const view = this.options.document.defaultView;
			const mark = anchor.getBoundingClientRect();
			if (!anchor.isConnected || mark.bottom < 0 || mark.top > view.innerHeight) {
				this.close();
				return;
			}
			const panel = host.shadowRoot.querySelector(".card");
			const { width, height } = panel.getBoundingClientRect();
			const below = mark.bottom + GAP;
			const top = below + height <= view.innerHeight ? below : Math.max(GAP, mark.top - GAP - height);
			panel.style.top = `${top}px`;
			panel.style.left = `${Math.max(GAP, Math.min(mark.left, view.innerWidth - width - GAP))}px`;
		}
		content(replies) {
			const element = (name, className, text = "") => {
				const node = this.options.document.createElement(name);
				node.className = className;
				node.textContent = text;
				return node;
			};
			const card = element("div", "card");
			card.setAttribute("role", "dialog");
			card.setAttribute("aria-label", L$1.title(replies.length));
			card.append(element("div", "title", L$1.title(replies.length)));
			for (const reply of replies.slice(0, this.options.config.max_shown)) {
				const entry = element("div", "reply");
				const line = element("div", "line");
				const time = element("time", "date", new Date(reply.date).toLocaleString(void 0, {
					dateStyle: "medium",
					timeStyle: "short"
				}));
				time.setAttribute("datetime", reply.date);
				const link = element("a", "open", `${L$1.open} ↗`);
				link.href = reply.url;
				link.target = "_blank";
				link.rel = "noopener";
				link.title = L$1.openHint;
				line.append(time, link);
				entry.append(line, element("div", "text", reply.text || L$1.noText));
				card.append(entry);
			}
			const hidden = replies.length - this.options.config.max_shown;
			if (hidden > 0) card.append(element("div", "more", L$1.more(hidden)));
			return card;
		}
		style() {
			const { colors, look, zIndex, fontFamily } = this.options;
			const style = this.options.document.createElement("style");
			style.textContent = `
:host { all: initial; }
.card { position: fixed; box-sizing: border-box; width: min(${look.width}, calc(100vw - 12px)); max-height: calc(100vh - 12px); overflow-y: auto; z-index: ${zIndex};
  padding: 12px 14px; border-radius: 10px; background: ${colors.background}; color: ${colors.text}; font: 13px/1.5 ${fontFamily}; box-shadow: 0 8px 28px rgba(0,0,0,.35); }
.title { font-weight: 600; }
.reply { margin-top: 10px; }
.line { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.date, .more { color: ${colors.muted}; font-size: 12px; }
.text { overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
.more { margin-top: 8px; }
a { color: ${colors.link}; text-decoration: none; padding: 2px 0; white-space: nowrap; }
a:hover { text-decoration: underline; }
a:focus-visible { outline: 2px solid ${colors.link}; outline-offset: 2px; border-radius: 3px; }
`;
			return style;
		}
	};
	var HIDDEN_STORAGE_KEY = "markify_hidden_v1";
	var POSTS_STORAGE_KEY = "markify_posts_v1";
	var storage = {
		getValue: async (key, fallback) => GM.getValue(key, fallback),
		setValue: (key, value) => GM.setValue(key, value)
	};
	var writes = Promise.resolve();
	async function loadMarks(store = storage) {
		return await store.getValue(HIDDEN_STORAGE_KEY, {});
	}
	function addMarks(incoming, store = storage) {
		const task = writes.catch(() => void 0).then(async () => {
			const marks = new Map(Object.entries(await loadMarks(store)).map(([site, threads]) => [site, new Map(Object.entries(threads))]));
			let changed = 0;
			for (const [site, threads] of Object.entries(incoming)) for (const [id, mark] of Object.entries(threads)) {
				const here = marks.get(site) ?? new Map();
				const known = here.get(id);
				if (known && Date.parse(known.at) >= Date.parse(mark.at)) continue;
				marks.set(site, here.set(id, mark));
				changed++;
			}
			if (changed) await store.setValue(HIDDEN_STORAGE_KEY, Object.fromEntries([...marks].map(([site, threads]) => [site, Object.fromEntries(threads)])));
			return changed;
		});
		writes = task;
		return task;
	}
	async function markThread(site, id, title, hidden, store = storage) {
		const known = (await loadMarks(store))[site]?.[id];
		const at = new Date(Math.max(Date.now(), known ? Date.parse(known.at) + 1 : 0)).toISOString();
		await addMarks(Object.fromEntries([[site, Object.fromEntries([[id, {
			hidden,
			title,
			at
		}]])]]), store);
	}
	function hiddenThreads(marks, site) {
		return Object.entries(marks).filter(([id]) => !site || id === site).flatMap(([siteId, threads]) => Object.entries(threads).filter(([, mark]) => mark.hidden).map(([id, { title, at }]) => ({
			site: siteId,
			id,
			title,
			at
		}))).sort((a, b) => b.at.localeCompare(a.at));
	}
	function withMarks(overrides, marks) {
		return Object.values(marks).some((threads) => Object.keys(threads).length) ? {
			...overrides,
			hidden: marks
		} : overrides;
	}
	function splitBackup(value) {
		if (typeof value !== "object" || value === null || !("hidden" in value)) return {
			overrides: value,
			marks: {}
		};
		const { hidden, ...overrides } = value;
		const entries = (item) => {
			if (typeof item !== "object" || item === null || Array.isArray(item)) throw new Error("hidden: expected threads by site and id");
			return Object.entries(item);
		};
		return {
			overrides,
			marks: Object.fromEntries(entries(hidden).map(([site, threads]) => [site, Object.fromEntries(entries(threads).map(([id, value]) => {
				const mark = value;
				if (typeof mark?.hidden !== "boolean" || typeof mark.title !== "string" || typeof mark.at !== "string" || !Number.isFinite(Date.parse(mark.at))) throw new Error(`hidden.${site}.${id}: expected hidden, title and at`);
				return [id, {
					hidden: mark.hidden,
					title: mark.title,
					at: mark.at
				}];
			}))]))
		};
	}
	function threadFacts(row, posts) {
		const fields = Object.entries(row.fields ?? {}).map(([name, value]) => [name, ruleFields[name].kind === "number" ? readCount(value) : value]);
		return {
			...Object.fromEntries(fields),
			title: row.title,
			text: [row.title, rowText(row.element)],
			post: posts[row.id]?.text || void 0
		};
	}
	function decide(row, known, config, address) {
		const mark = known.marks[row.id];
		if (mark) return mark.hidden ? { hidden: { by: "reader" } } : {};
		if (known.answered.has(row.id)) return {};
		const { hit, needsPost } = matchHideRules(config.rules, threadFacts(row, known.posts), address);
		if (hit) return { hidden: {
			by: "rule",
			...hit
		} };
		return needsPost && !known.posts[row.id] ? { needsPost } : {};
	}
	function rowText(element) {
		const parts = [];
		const walk = (node) => {
			if (node.nodeType === 3) {
				if (node.textContent?.trim()) parts.push(node.textContent.trim());
				return;
			}
			if (node.nodeType !== 1 || node.hasAttribute("data-markify-owned")) return;
			node.childNodes.forEach(walk);
		};
		walk(element);
		return parts.join(" ");
	}
	var ONE_POST = [
		"ACCESS_DENIED",
		"HTTP_ERROR",
		"API_REJECTED",
		"INVALID_RESPONSE"
	];
	async function readPosts(ids, profile, host, signal, onRead) {
		const { post, max_reads, retry_minutes } = profile.hide;
		let state = await host.load();
		if (!post || state.pausedUntil && host.now() < Date.parse(state.pausedUntil)) return;
		const oldest = new Date(host.now() - post.keep_days * 864e5).toISOString();
		const kept = Object.fromEntries(Object.entries(state.posts).filter(([, entry]) => entry.at >= oldest));
		state = { posts: kept };
		onRead(state);
		let first = true;
		for (const id of ids.filter((id) => !kept[id]).slice(0, max_reads)) try {
			if (!first) await host.delay(signal);
			first = false;
			if (signal.aborted) return;
			let text = "";
			try {
				text = await fetchFirstPost(id, host.fetcher, profile, { signal });
			} catch (error) {
				if (stopsBatch(error) || !ONE_POST.includes(String(error.code))) throw error;
			}
			state = { posts: {
				...state.posts,
				[id]: {
					text,
					at: new Date(host.now()).toISOString()
				}
			} };
			await host.store(state);
			onRead(state);
		} catch (error) {
			if (signal.aborted) return;
			logger.info(`Posts for the hide rules not read: ${error instanceof Error ? error.message : String(error)}`);
			if (stopsBatch(error)) await host.store({
				...state,
				pausedUntil: new Date(host.now() + retry_minutes * 6e4).toISOString()
			});
			return;
		}
	}
	var BUTTON = "markify-hide-button";
	var NOTE = "markify-hidden-note";
	var L = {
		hide: (title) => t$1(`Hide ${title}`, `不再显示：${title}`),
		hideHint: t$1("Hide this thread on lists", "以后在列表里不显示这个帖子"),
		byReader: t$1("You hid this", "你隐藏的"),
		byRule: (name, text) => t$1(`Hidden by the rule “${name}”`, `被规则“${name}”隐藏`) + (text ? t$1(`: ${text}`, `：${text}`) : ""),
		showAgain: t$1("Show again", "恢复显示"),
		alwaysShow: t$1("Always show this one", "这个帖子一直显示"),
		count: (count) => t$1(`${count} hidden`, `已隐藏 ${count}`),
		reading: (count) => t$1(`checking ${count}`, `还在检查 ${count}`),
		reveal: t$1("Show the hidden threads with the reason", "显示已隐藏的帖子和原因"),
		conceal: t$1("Hide them again", "重新隐藏")
	};
	var RowHider = class {
		options;
		control;
		posts;
		decided = new Map();
		shown = new Map();
		reveal = false;
		abort = new AbortController();
		waiting = new Set();
		asked = new Set();
		reading = false;
		constructor(options) {
			this.options = options;
			this.control = options.document.createElement("button");
			this.control.type = "button";
			this.control.id = "markify-hidden-toggle";
			this.control.style.cssText = "background:transparent;color:inherit;border:1px solid currentColor;border-radius:8px;padding:10px 14px;font:inherit;cursor:pointer;";
			this.control.addEventListener("click", () => {
				this.reveal = !this.reveal;
				options.refresh();
			});
		}
		async prepare(rows) {
			const { config, address } = this.options;
			const looks = rulesNeedPosts(config, address);
			const { marks, answered } = await this.options.load();
			if (looks) this.posts ??= await this.options.posts();
			const posts = this.posts ?? {};
			this.decided.clear();
			for (const row of rows) this.decided.set(row.id, decide(row, {
				marks,
				answered,
				posts
			}, config, address));
			if (!looks) return;
			const next = rows.map((row) => row.id).filter((id) => this.decided.get(id)?.needsPost && !this.asked.has(id)).slice(0, Math.max(0, config.max_reads - this.asked.size));
			if (next.length && !this.reading) this.read(next);
		}
		async read(ids) {
			this.reading = true;
			this.waiting = new Set(ids);
			for (const id of ids) this.asked.add(id);
			try {
				await this.options.read(ids, this.abort.signal, ({ posts }) => {
					this.posts = posts;
					for (const id of ids) if (posts[id]) this.waiting.delete(id);
					if (!this.abort.signal.aborted) this.options.refresh();
				});
			} finally {
				this.reading = false;
				this.waiting.clear();
				if (!this.abort.signal.aborted) this.options.refresh();
			}
		}
		place(row, host, wrapper) {
			const hidden = this.decided.get(row.id)?.hidden;
			const visible = !hidden || this.reveal;
			this.placeButton(row, wrapper, !hidden);
			this.placeNote(row, host, visible ? hidden : void 0);
			if (visible) this.show(row.element);
			else {
				if (!this.shown.has(row.element)) this.shown.set(row.element, row.element.style.display);
				row.element.style.setProperty("display", "none", "important");
			}
			return visible;
		}
		release(row, host) {
			this.show(row.element);
			this.placeNote(row, host, void 0);
		}
		update() {
			const count = [...this.decided.values()].filter(({ hidden }) => hidden).length;
			const parts = [...count ? [L.count(count)] : [], ...this.waiting.size ? [L.reading(this.waiting.size)] : []];
			this.control.textContent = `${this.options.config.icon} ${parts.join(" · ")}`;
			this.control.disabled = !count;
			this.control.title = this.reveal ? L.conceal : L.reveal;
			this.control.setAttribute("aria-pressed", String(this.reveal));
			return parts.length > 0;
		}
		clear() {
			this.abort.abort();
		}
		show(element) {
			const display = this.shown.get(element);
			if (display === void 0) return;
			element.style.display = display;
			this.shown.delete(element);
		}
		placeButton(row, wrapper, wanted) {
			const existing = wrapper.querySelector(`.${BUTTON}`);
			if (!wanted || existing) {
				if (!wanted) existing?.remove();
				return;
			}
			const button = this.button(this.options.config.icon, () => this.options.mark(row.id, row.title, true));
			button.className = BUTTON;
			button.title = L.hideHint;
			button.setAttribute("aria-label", L.hide(row.title));
			button.style.cssText = "grid-area:1/2;background:none;border:0;border-radius:4px;box-shadow:none;margin:0;padding:0;min-width:24px;min-height:24px;font-size:14px;line-height:1;cursor:pointer;";
			wrapper.style.setProperty("--markify-saved", "2/1");
			wrapper.style.setProperty("--markify-replied", "2/2");
			wrapper.firstElementChild.after(button);
		}
		placeNote(row, host, hidden) {
			const existing = [...host.children].find((child) => child.classList.contains(NOTE));
			if (!hidden) {
				existing?.remove();
				return;
			}
			const reason = hidden.by === "reader" ? L.byReader : L.byRule(hidden.name, hidden.text);
			if (existing?.firstChild?.textContent === reason) return;
			existing?.remove();
			const { document, fontFamily } = this.options;
			const note = document.createElement("div");
			note.className = NOTE;
			note.dataset.markifyOwned = "hidden";
			note.dataset.markifyReason = hidden.by === "reader" ? "reader" : hidden.rule;
			note.style.cssText = `position:relative;z-index:20;grid-column:1/-1;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;margin-top:6px;font:12px/1.5 ${fontFamily};overflow-wrap:anywhere;`;
			const text = document.createElement("span");
			text.textContent = reason;
			const back = this.button(hidden.by === "reader" ? L.showAgain : L.alwaysShow, () => this.options.mark(row.id, row.title, false));
			back.style.cssText = "background:transparent;color:inherit;border:1px solid currentColor;border-radius:6px;padding:4px 10px;min-height:24px;font:inherit;cursor:pointer;";
			note.append(text, back);
			host.append(note);
		}
		button(text, act) {
			const button = this.options.document.createElement("button");
			button.type = "button";
			button.textContent = text;
			for (const event of ["pointerdown", "keydown"]) button.addEventListener(event, (e) => e.stopPropagation());
			button.addEventListener("click", (event) => {
				event.preventDefault();
				event.stopPropagation();
				act().then(() => this.options.refresh());
			});
			return button;
		}
	};
	var WATCH_STORAGE_KEY = "markify_watch_v1";
	function isDue(state, intervalMinutes, now) {
		return !state.stopped && (!state.lastRun || now - Date.parse(state.lastRun) >= intervalMinutes * 6e4);
	}
	function threadsToSave(hits, history, minNewReplies) {
		const saved = new Map(history.map((record) => [record.id, record]));
		return hits.filter((hit) => {
			const record = saved.get(hit.id);
			return !record || hit.replies !== void 0 && record.replies !== void 0 && hit.replies - record.replies >= minNewReplies;
		});
	}
	async function runWatchRound(profile, host, signal) {
		const watch = profile.watch;
		const at = new Date(host.now()).toISOString();
		await host.store({
			...await host.load(),
			lastRun: at
		});
		const state = {
			lastRun: at,
			saved: [],
			failed: []
		};
		const stop = (error) => {
			state.stopped = {
				code: String(error.code),
				message: error instanceof Error ? error.message : String(error),
				at
			};
		};
		const files = [];
		try {
			const hits = matchWatchRules(await fetchThreadList(host.fetcher, profile, { signal }), watch.rules, host.now());
			for (const hit of threadsToSave(hits, await host.history(), watch.min_new_replies).slice(0, watch.max_saves)) {
				await host.delay(signal);
				try {
					files.push({
						id: hit.id,
						title: hit.title,
						...await host.export(hit, signal)
					});
					state.saved.push({
						id: hit.id,
						title: hit.title,
						rule: hit.rule
					});
				} catch (error) {
					if (signal.aborted) throw error;
					state.failed.push({
						id: hit.id,
						title: hit.title,
						reason: error instanceof Error ? error.message : String(error)
					});
					if (stopsBatch(error)) {
						stop(error);
						break;
					}
				}
			}
		} catch (error) {
			if (signal.aborted) throw error;
			if (stopsBatch(error)) stop(error);
			else state.failed.push({
				id: "",
				title: "",
				reason: error instanceof Error ? error.message : String(error)
			});
		}
		if (files.length) await host.save(files);
		await host.store(state);
		return state;
	}
	var downloadButton = null;
	var activeButton = null;
	var activeSingleAbort = null;
	var activeBatchManager = null;
	var routeGeneration = 0;
	var threadMark;
	function snapshotOf(metadata) {
		return {
			replies: typeof metadata?.replies === "number" ? metadata.replies : void 0,
			updated: typeof metadata?.updated === "string" ? metadata.updated : void 0
		};
	}
	function gapsNote(reports) {
		const gaps = describeGaps(reports);
		return gaps && ` ${formatMessage(notifications.messages.export_gaps, { gaps })}`;
	}
	function pause(delay, signal) {
		const min = delay.min_ms ?? 1e3;
		const base = min + Math.random() * Math.max(0, (delay.max_ms ?? min) - min);
		const milliseconds = Math.max(0, Math.round(base * (1 + (Math.random() * 2 - 1) * (delay.jitter ?? 0))));
		return new Promise((resolve, reject) => {
			const timer = setTimeout(finish, milliseconds);
			function finish() {
				signal.removeEventListener("abort", cancel);
				resolve();
			}
			function cancel() {
				clearTimeout(timer);
				signal.removeEventListener("abort", cancel);
				reject(new DOMException("Download cancelled", "AbortError"));
			}
			if (signal.aborted) cancel();
			else signal.addEventListener("abort", cancel, { once: true });
		});
	}
	function configuredBatchDelay(signal, profile = currentProfile()) {
		const delay = notifications.delays.batch_item;
		return pause({
			...delay,
			min_ms: profile?.runtime.batch_min_ms ?? delay.min_ms,
			max_ms: profile?.runtime.batch_max_ms ?? delay.max_ms
		}, signal);
	}
	async function activateRoute(route) {
		const generation = ++routeGeneration;
		activeSingleAbort?.abort();
		activeBatchManager?.destroy();
		activeBatchManager = null;
		threadMark?.clear();
		threadMark = void 0;
		const toolbar = document.querySelector("#markify-container");
		if (toolbar) toolbar.style.display = "none";
		if (!route) return;
		const profile = getProfiles()[route.profileId];
		if (!profile) return;
		if (route.kind === "thread") {
			if (toolbar) toolbar.style.display = "flex";
			await showDownloadStatus(route, profile, generation);
			return;
		}
		if (route.kind !== "listing" || generation !== routeGeneration) return;
		const snapshots = new Map();
		const reports = new Map();
		const manager = new BatchDownloadManager(new ProfileBatchCapability(profile, async (id, onProgress, signal, item) => {
			if (!item) throw new Error("Batch item URL is missing");
			const result = await convert({
				url: item.url,
				templates,
				fetcher: createProfileFetcher(profile),
				adapterConfig: profile,
				signal,
				onProgress,
				metadataSnapshot: {
					title: item.title,
					url: item.url,
					id,
					tags: profile.metadata?.tags,
					date: formatDate(),
					downloaded: formatDate()
				},
				includeFrontmatter: true,
				strategy: "api-only"
			});
			snapshots.set(id, snapshotOf(result.metadata));
			reports.set(id, result.metadata.report);
			return result.markdown;
		}, {
			document,
			url: () => window.location.href
		}), {
			saveHistory: (items, site, active) => markManyAsDownloaded(items.map((item) => ({
				...item,
				...snapshots.get(item.id)
			})), site, "batch", active),
			note: (items) => gapsNote(items.map((item) => reports.get(item.id))),
			delay: (signal) => configuredBatchDelay(signal, profile),
			notify: (text) => GM.notification({
				text,
				title: pkg?.package?.strings?.app_title_batch || "Markify Batch Download",
				timeout: notifications?.timeouts?.long || 5e3
			}),
			marks: profile.replies?.enabled ? replyMarks(profile.site.id, profile.replies) : void 0,
			hiding: profile.hide.enabled ? rowHider(profile, () => {
				manager.refresh();
			}) : void 0
		});
		if (generation !== routeGeneration) {
			manager.destroy();
			return;
		}
		activeBatchManager = manager;
		manager.initializeUI();
		if (await updateReplies(profile) && generation === routeGeneration) manager.refresh();
	}
	var loadReplies = async (siteId) => (await GM.getValue("markify_replies_v1", {}))[siteId] ?? { replies: [] };
	var storeReplies = async (siteId, state) => {
		await GM.setValue(REPLIES_STORAGE_KEY, {
			...await GM.getValue(REPLIES_STORAGE_KEY, {}),
			[siteId]: state
		});
	};
	function replyMarks(siteId, config) {
		return new ReplyMarks({
			document,
			load: async () => repliesByThread((await loadReplies(siteId)).replies),
			config,
			look: ui.ui.replies,
			colors: {
				background: theme.colors.surface,
				text: theme.colors.text_primary,
				muted: theme.colors.text_muted,
				link: theme.colors.text_secondary
			},
			zIndex: ui.ui.position.z_index + 1,
			fontFamily: ui.ui.style.font_family
		});
	}
	var loadPosts = async (siteId) => (await GM.getValue("markify_posts_v1", {}))[siteId] ?? { posts: {} };
	var storePosts = async (siteId, state) => {
		await GM.setValue(POSTS_STORAGE_KEY, {
			...await GM.getValue(POSTS_STORAGE_KEY, {}),
			[siteId]: state
		});
	};
	var listAddress = () => window.location.pathname + window.location.search;
	async function hideKnowledge(siteId) {
		const [marks, { replies }] = await Promise.all([loadMarks(), loadReplies(siteId)]);
		return {
			marks: marks[siteId] ?? {},
			answered: new Set(replies.map((reply) => reply.threadId))
		};
	}
	var allHideKnowledge = async (siteId) => ({
		...await hideKnowledge(siteId),
		posts: (await loadPosts(siteId)).posts
	});
	var openRows = (profile) => new ProfileBatchCapability(profile, async () => null, {
		document,
		url: () => window.location.href
	}).extractRows();
	async function openList() {
		const profile = currentProfile();
		if (!profile || classifyRoute(window.location.href, profile)?.kind !== "listing") return void 0;
		const { marks, answered, posts } = await allHideKnowledge(profile.site.id);
		const rows = openRows(profile).map((row) => ({
			title: row.title,
			facts: threadFacts(row, posts),
			kept: answered.has(row.id) || marks[row.id]?.hidden === false,
			asked: !!posts[row.id]
		}));
		return rows.length ? {
			address: listAddress(),
			rows
		} : void 0;
	}
	function untilVisible(signal) {
		if (document.visibilityState === "visible" || signal.aborted) return Promise.resolve();
		return new Promise((resolve) => {
			const check = () => {
				if (document.visibilityState !== "visible" && !signal.aborted) return;
				document.removeEventListener("visibilitychange", check);
				signal.removeEventListener("abort", check);
				resolve();
			};
			document.addEventListener("visibilitychange", check);
			signal.addEventListener("abort", check);
		});
	}
	function rowHider(profile, refresh) {
		const { hide, site: { id: siteId } } = profile;
		return new RowHider({
			document,
			config: hide,
			address: listAddress(),
			refresh,
			fontFamily: ui.ui.style.font_family,
			load: () => hideKnowledge(siteId),
			posts: async () => (await loadPosts(siteId)).posts,
			mark: (id, title, hidden) => markThread(siteId, id, title, hidden),
			read: (ids, signal, onRead) => navigator.locks.request(`${POSTS_STORAGE_KEY}:${siteId}`, { signal }, () => readPosts(ids, profile, {
				fetcher: createProfileFetcher(profile),
				load: () => loadPosts(siteId),
				store: (state) => storePosts(siteId, state),
				now: Date.now,
				delay: async (abort) => {
					await pause(hide.post.delay, abort);
					await untilVisible(abort);
				}
			}, signal, onRead)).catch((error) => {
				if (!signal.aborted) console.error("[Markify] Reading posts for the hide rules failed", error);
			})
		});
	}
	async function toggleHidden() {
		const route = routeFor(window.location.href);
		const profile = route ? getProfiles()[route.profileId] : void 0;
		const say = (text) => GM.notification({
			text,
			title: pkg.package.strings.app_title,
			timeout: notifications.timeouts.medium
		});
		if (route?.kind !== "thread" || !route.id || !profile) {
			say(formatMessage(notifications.messages.not_a_thread, { icon: currentProfile()?.hide.icon }));
			return;
		}
		const title = (await getPageMetadata(window.location.href)).metadata.title;
		const hidden = !(await loadMarks())[profile.site.id]?.[route.id]?.hidden;
		await markThread(profile.site.id, route.id, title, hidden);
		say(formatMessage(hidden ? notifications.messages.thread_hidden : notifications.messages.thread_shown, { title }));
	}
	var exportSettings = async (overrides) => JSON.stringify(withMarks(overrides, await loadMarks()), null, 2);
	async function importSettings(value) {
		const { overrides, marks } = splitBackup(value);
		await saveOverrides(overrides);
		await addMarks(marks);
	}
	async function updateReplies(profile) {
		const { replies: config, site: { id } } = profile;
		if (!config) return false;
		if (!config.enabled) {
			if ((await loadReplies(id)).checkedAt) await storeReplies(id, void 0);
			return false;
		}
		return navigator.locks.request(`${REPLIES_STORAGE_KEY}:${id}`, { ifAvailable: true }, async (lock) => {
			if (!lock || !repliesDue(await loadReplies(id), config, Date.now())) return false;
			return refreshReplies(profile, {
				fetcher: createProfileFetcher(profile),
				load: () => loadReplies(id),
				store: (state) => storeReplies(id, state),
				now: Date.now
			});
		});
	}
	async function convertToMarkdown(url, metadataSnapshot, profile, signal) {
		const adapter = findProfileAdapter(url) ?? findSiteAdapter(url, builtInAdapters);
		logger.info(`Using adapter: ${adapter?.name || "None"}`);
		return convert({
			url,
			document,
			templates,
			fetcher: profile ? createProfileFetcher(profile) : createFetchFetcher(3e4),
			adapterConfig: profile,
			metadataSnapshot,
			signal,
			onProgress: (progress) => {
				if (!signal.aborted && activeButton) activeButton.textContent = progress;
			},
			includeFrontmatter: true,
			conversion: {
				headingStyle: ui?.conversion?.heading_style || "atx",
				codeBlockStyle: ui?.conversion?.code_block_style || "fenced",
				emDelimiter: ui?.conversion?.em_delimiter || "*",
				strongDelimiter: ui?.conversion?.strong_delimiter || "**",
				linkStyle: ui?.conversion?.link_style || "inlined",
				removeElements: ui?.conversion?.remove_elements?.tags || [
					"script",
					"style",
					"nav",
					"header",
					"footer",
					"aside",
					"iframe"
				]
			}
		});
	}
	async function getPageMetadata(url) {
		const adapter = findProfileAdapter(url) ?? findSiteAdapter(url, builtInAdapters);
		const metadata = {
			title: document.title || "Untitled",
			url,
			date: formatDate(),
			downloaded: formatDate()
		};
		if (adapter?.extractMetadata) {
			const customMetadata = await adapter.extractMetadata(document, url);
			Object.assign(metadata, customMetadata);
		} else {
			const authorMeta = document.querySelector("meta[name=\"author\"]");
			const descMeta = document.querySelector("meta[name=\"description\"]");
			const keywordsMeta = document.querySelector("meta[name=\"keywords\"]");
			if (authorMeta?.content) metadata.author = authorMeta.content;
			if (descMeta?.content) metadata.description = descMeta.content;
			metadata.tags = keywordsMeta?.content.split(",").map((tag) => tag.trim()).filter((tag) => tag.length > 0) || ["web-clip"];
		}
		if (adapter?.frontmatterFields) Object.assign(metadata, adapter.frontmatterFields);
		return {
			metadata,
			adapter
		};
	}
	function downloadMarkdown(content, filename) {
		const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = filename;
		a.style.display = "none";
		document.body.appendChild(a);
		a.click();
		setTimeout(() => {
			document.body.removeChild(a);
			URL.revokeObjectURL(url);
		}, notifications?.delays?.cleanup || 100);
	}
	function routeFor(url) {
		return classifyRegistryRoute(url, getProfiles());
	}
	async function handleDownload(mode = "download") {
		if (activeSingleAbort) return;
		const startUrl = window.location.href;
		const route = routeFor(startUrl);
		const profile = route ? getProfiles()[route.profileId] : void 0;
		const controller = new AbortController();
		activeSingleAbort = controller;
		try {
			const captured = await getPageMetadata(startUrl);
			const result = await convertToMarkdown(startUrl, captured.metadata, profile, controller.signal);
			if (controller.signal.aborted) return;
			const metadata = result.metadata;
			const adapter = captured.adapter;
			const filenameTemplate = profile?.filename.single ?? templates?.filename?.single ?? "{title}";
			const { applyFilenameTemplate } = await Promise.resolve().then(() => src_exports);
			const filename = applyFilenameTemplate(filenameTemplate, {
				title: metadata.title || captured.metadata.title || "untitled",
				id: route?.id,
				author: metadata.author,
				site: profile?.site.id ?? adapter?.name,
				date: formatDate()
			}) + ".md";
			if (mode === "clipboard") {
				await GM.setClipboard(result.markdown, "text");
				GM.notification({
					text: (notifications?.messages?.clipboard_success || "Copied to clipboard!") + gapsNote([metadata.report]),
					title: pkg?.package?.strings?.app_title || "Markify",
					timeout: notifications?.timeouts?.short || 2e3
				});
			} else {
				downloadMarkdown(result.markdown, filename);
				GM.notification({
					text: formatMessage(notifications?.messages?.download_success || "Downloaded {filename}", { filename }) + gapsNote([metadata.report]),
					title: pkg?.package?.strings?.app_title || "Markify",
					timeout: notifications?.timeouts?.medium || 3e3
				});
				if (route?.id && profile) {
					await markAsDownloaded(route.id, profile.site.id, metadata.title || captured.metadata.title, "single", snapshotOf(metadata));
					refreshMarks(profile.site.id, [route.id]);
				}
			}
			const stats = await GM.getValue("markify_stats", 0);
			await GM.setValue("markify_stats", stats + 1);
		} catch (error) {
			if (controller.signal.aborted) return;
			console.error("Failed to convert page:", error);
			GM.notification({
				text: formatMessage(notifications.messages.conversion_failed, { reason: error instanceof Error ? error.message : String(error) }),
				title: pkg?.package?.strings?.app_title || "Markify",
				timeout: notifications?.timeouts?.long || 5e3
			});
		} finally {
			if (activeSingleAbort === controller) activeSingleAbort = null;
			if (activeButton) {
				activeButton.textContent = activeButton === downloadButton ? ui?.ui?.buttons?.download_text || "📥 Markify" : ui?.ui?.buttons?.copy_text || "📋 Copy";
				activeButton = null;
			}
		}
	}
	var isCurrent = (route) => routeFor(window.location.href)?.key === route.key;
	function showMark(route, profile, change) {
		const icon = ui?.ui?.indicators?.downloaded_icon || "✓";
		threadMark ??= new ThreadMark({
			document,
			selectors: profile.metadata?.title_selectors ?? [],
			fallback: "#markify-container",
			fontSize: ui?.ui?.indicators?.font_size_title || "1.2em"
		}, route.pollMs);
		threadMark.show(!change?.changed ? {
			status: "downloaded",
			text: icon,
			title: ui?.ui?.indicators?.downloaded_tooltip || "Already downloaded",
			color: theme?.colors?.success || "#22c55e"
		} : {
			status: "updated",
			text: `${icon} ↻${change.newReplies ? ` +${change.newReplies}` : ""}`,
			title: change.newReplies ? t$1(`Downloaded; ${change.newReplies} new replies since`, `已下载；之后新增 ${change.newReplies} 条回复`) : t$1("Downloaded; updated since", "已下载；之后有更新"),
			color: theme?.colors?.warning || "#f59e0b"
		});
	}
	async function showDownloadStatus(route, profile, generation) {
		const active = () => generation === routeGeneration && isCurrent(route);
		if (!route.id || !await isDownloaded(route.id, profile.site.id) || !active()) return;
		showMark(route, profile);
		try {
			const status = await recordCheck(route.id, profile.site.id, await fetchThreadState(route.id, createProfileFetcher(profile), profile));
			if (active() && status?.changed) showMark(route, profile, status);
		} catch (error) {
			logger.info(`Update check skipped: ${error instanceof Error ? error.message : String(error)}`);
		}
	}
	function refreshMarks(site, ids) {
		const route = routeFor(window.location.href);
		const profile = route ? getProfiles()[route.profileId] : void 0;
		if (!route || !profile || profile.site.id !== site) return;
		if (route.kind === "thread" && route.id && ids.includes(route.id)) showMark({
			...route,
			pollMs: profile.runtime.poll_ms
		}, profile);
		else activeBatchManager?.refresh();
	}
	async function createDownloadButton() {
		const container = document.createElement("div");
		container.id = "markify-container";
		Object.assign(container.style, {
			position: "fixed",
			top: ui?.ui?.position?.default_top || "20px",
			right: ui?.ui?.position?.default_right || "20px",
			zIndex: String(ui?.ui?.position?.z_index || 9999),
			display: "flex",
			gap: ui?.ui?.buttons?.gap || "8px",
			flexDirection: "row",
			cursor: "move",
			userSelect: "none"
		});
		container.style.display = "none";
		let isDragging = false;
		let currentX;
		let currentY;
		let initialX;
		let initialY;
		container.addEventListener("mousedown", (e) => {
			if (e.target.tagName === "BUTTON") return;
			e.preventDefault();
			isDragging = true;
			const rect = container.getBoundingClientRect();
			initialX = e.clientX - rect.left;
			initialY = e.clientY - rect.top;
			container.style.cursor = "grabbing";
		});
		document.addEventListener("mousemove", (e) => {
			if (!isDragging) return;
			e.preventDefault();
			currentX = e.clientX - initialX;
			currentY = e.clientY - initialY;
			const maxX = window.innerWidth - container.offsetWidth;
			const maxY = window.innerHeight - container.offsetHeight;
			currentX = Math.max(0, Math.min(currentX, maxX));
			currentY = Math.max(0, Math.min(currentY, maxY));
			container.style.left = currentX + "px";
			container.style.top = currentY + "px";
			container.style.right = "auto";
			container.style.bottom = "auto";
		});
		document.addEventListener("mouseup", () => {
			if (isDragging) {
				isDragging = false;
				container.style.cursor = "move";
				const rect = container.getBoundingClientRect();
				GM.setValue("markify_button_x", rect.left);
				GM.setValue("markify_button_y", rect.top);
			}
		});
		const savedX = await GM.getValue("markify_button_x", null);
		const savedY = await GM.getValue("markify_button_y", null);
		if (savedX !== null && savedY !== null) {
			container.style.left = savedX + "px";
			container.style.top = savedY + "px";
			container.style.right = "auto";
		}
		const baseButtonStyle = {
			padding: ui?.ui?.style?.padding || "10px 18px",
			border: "none",
			borderRadius: ui?.ui?.style?.border_radius || "8px",
			fontSize: ui?.ui?.style?.font_size || "14px",
			fontWeight: ui?.ui?.style?.font_weight || "600",
			cursor: "pointer",
			transition: ui?.ui?.animations?.transition || "all 0.2s ease",
			fontFamily: ui?.ui?.style?.font_family || "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif",
			color: "white"
		};
		const downloadBtn = document.createElement("button");
		downloadBtn.textContent = ui?.ui?.buttons?.download_text || "📥 Markify";
		downloadButton = downloadBtn;
		downloadBtn.id = "markify-download-btn";
		Object.assign(downloadBtn.style, {
			...baseButtonStyle,
			backgroundColor: theme?.colors?.primary || "#7c3aed",
			boxShadow: ui?.ui?.shadows?.button_default || "0 2px 4px rgba(0,0,0,0.1)"
		});
		downloadBtn.addEventListener("mouseenter", () => {
			downloadBtn.style.backgroundColor = theme?.colors?.primary_hover || "#6d28d9";
			downloadBtn.style.transform = ui?.ui?.animations?.hover_transform || "translateY(-2px)";
			downloadBtn.style.boxShadow = ui?.ui?.shadows?.button_hover || "0 4px 8px rgba(0,0,0,0.2)";
		});
		downloadBtn.addEventListener("mouseleave", () => {
			downloadBtn.style.backgroundColor = theme?.colors?.primary || "#7c3aed";
			downloadBtn.style.transform = "translateY(0)";
			downloadBtn.style.boxShadow = ui?.ui?.shadows?.button_default || "0 2px 4px rgba(0,0,0,0.1)";
		});
		downloadBtn.addEventListener("click", () => {
			if (activeSingleAbort) return;
			activeButton = downloadBtn;
			handleDownload("download");
		});
		const copyBtn = document.createElement("button");
		copyBtn.textContent = ui?.ui?.buttons?.copy_text || "📋 Copy";
		copyBtn.id = "markify-copy-btn";
		Object.assign(copyBtn.style, {
			...baseButtonStyle,
			backgroundColor: theme?.colors?.secondary || "#059669",
			boxShadow: ui?.ui?.shadows?.copy_default || "0 2px 4px rgba(0,0,0,0.1)"
		});
		copyBtn.addEventListener("mouseenter", () => {
			copyBtn.style.backgroundColor = theme?.colors?.secondary_hover || "#047857";
			copyBtn.style.transform = ui?.ui?.animations?.hover_transform || "translateY(-2px)";
			copyBtn.style.boxShadow = ui?.ui?.shadows?.copy_hover || "0 4px 8px rgba(0,0,0,0.2)";
		});
		copyBtn.addEventListener("mouseleave", () => {
			copyBtn.style.backgroundColor = theme?.colors?.secondary || "#059669";
			copyBtn.style.transform = "translateY(0)";
			copyBtn.style.boxShadow = ui?.ui?.shadows?.copy_default || "0 2px 4px rgba(0,0,0,0.1)";
		});
		copyBtn.addEventListener("click", () => {
			if (activeSingleAbort) return;
			activeButton = copyBtn;
			handleDownload("clipboard");
		});
		container.appendChild(downloadBtn);
		container.appendChild(copyBtn);
		document.body.appendChild(container);
	}
	function currentProfile() {
		return Object.values(getProfiles()).find((profile) => profile.enabled && profile.site.origins.includes(window.location.origin));
	}
	function listingName(profile) {
		const listing = new ProfileBatchCapability(profile, async () => null, {
			document,
			url: () => window.location.href
		});
		return listing.isListingPage() ? listing.getFilenameContext() : {};
	}
	var agentHost = {
		version: pkg?.package?.version ?? "dev",
		location: () => window.location.href,
		profile: currentProfile,
		async exportThread(url, options) {
			const profile = currentProfile();
			const route = classifyRoute(url, profile);
			const current = classifyRoute(window.location.href, profile);
			const snapshot = current?.kind === "thread" && current.id === route?.id ? (await getPageMetadata(window.location.href)).metadata : {
				title: options.title || "Untitled",
				url,
				id: route?.id,
				tags: profile.metadata?.tags,
				date: formatDate(),
				downloaded: formatDate()
			};
			const result = await convertToMarkdown(url, {
				...snapshot,
				url
			}, profile, options.signal ?? new AbortController().signal);
			const title = result.metadata.title || snapshot.title || "untitled";
			const filename = applyFilenameTemplate(profile.filename.single, {
				title,
				id: route?.id,
				author: result.metadata.author,
				site: profile.site.id,
				date: formatDate()
			}) + ".md";
			if (options.download) {
				downloadMarkdown(result.markdown, filename);
				if (route?.id) {
					await markAsDownloaded(route.id, profile.site.id, title, "single", snapshotOf(result.metadata));
					refreshMarks(profile.site.id, [route.id]);
				}
			}
			const { report, ...metadata } = result.metadata;
			return {
				markdown: result.markdown,
				filename,
				title,
				metadata,
				report
			};
		},
		async listRows() {
			const profile = currentProfile();
			if (!profile || classifyRoute(window.location.href, profile)?.kind !== "listing") return null;
			const rows = openRows(profile);
			const done = new Set((await getDownloadHistory()).filter((record) => record.site === profile.site.id).map((record) => record.id));
			const known = await allHideKnowledge(profile.site.id);
			return rows.map((row) => {
				const hidden = profile.hide.enabled ? decide(row, known, profile.hide, listAddress()).hidden : void 0;
				return {
					id: row.id,
					title: row.title,
					url: row.url,
					downloaded: done.has(row.id),
					...profile.replies?.enabled ? { replied: known.answered.has(row.id) } : {},
					...hidden ? { hidden: hidden.by === "reader" ? { by: hidden.by } : {
						by: hidden.by,
						rule: hidden.name,
						text: hidden.text
					} } : {}
				};
			});
		},
		async replies() {
			const profile = currentProfile();
			if (!profile?.replies?.enabled) return null;
			const { checkedAt, replies, error } = await loadReplies(profile.site.id);
			return {
				checkedAt,
				items: replies,
				...error ? { error } : {}
			};
		},
		async history(siteId) {
			return (await getDownloadHistory()).filter((record) => record.site === siteId).map(({ id, title, downloadedAt, type }) => ({
				id,
				title,
				downloadedAt,
				type
			}));
		},
		async watch() {
			const profile = currentProfile();
			if (!profile?.watch) return null;
			return {
				enabled: profile.watch.enabled,
				intervalMinutes: profile.watch.interval_minutes,
				...(await loadWatch())[profile.site.id]
			};
		},
		async changed(id) {
			const profile = currentProfile();
			return (await recordCheck(id, profile.site.id, await fetchThreadState(id, createProfileFetcher(profile), profile)))?.changed ?? true;
		},
		async downloadZip(items, type) {
			const profile = currentProfile();
			const context = {
				type: type ?? "export",
				tagname: String(items.length),
				...type ? {} : listingName(profile),
				site: profile.site.id,
				date: formatDate()
			};
			const used = new Set();
			const files = items.map((item, index) => {
				const base = applyFilenameTemplate(profile.filename.batch_item, {
					...context,
					id: item.id,
					title: item.title,
					index: String(index + 1).padStart(3, "0")
				});
				let name = `${base}.md`;
				if (used.has(name.toLowerCase())) name = `${base} [${item.id}].md`;
				used.add(name.toLowerCase());
				return {
					name,
					input: item.markdown
				};
			});
			const archive = `${applyFilenameTemplate(profile.filename.batch, context)}.zip`;
			initiateDownload(await E(files).blob(), archive);
			await markManyAsDownloaded(items.map(({ id, title, metadata }) => ({
				id,
				title,
				...snapshotOf(metadata)
			})), profile.site.id, "batch");
			refreshMarks(profile.site.id, items.map((item) => item.id));
			return archive;
		},
		delay: (signal) => configuredBatchDelay(signal ?? new AbortController().signal),
		async token(siteId) {
			return normalizeAgentSettings(await GM.getValue(AGENT_API_STORAGE_KEY, null)).sites[siteId]?.token;
		}
	};
	var agentApi = createAgentApi(agentHost);
	var agentApiInstalled = false;
	function installAgentApiOnce() {
		if (!agentApiInstalled) agentApiInstalled = installAgentApi(typeof unsafeWindow !== "undefined" ? unsafeWindow : window, agentApi);
		return agentApiInstalled;
	}
	async function agentApiMenu(action, profile = currentProfile()) {
		if (!profile) {
			GM.notification({
				text: "Markify has no profile for this site.",
				title: "Markify",
				timeout: 3e3
			});
			return;
		}
		const settings = normalizeAgentSettings(await GM.getValue(AGENT_API_STORAGE_KEY, null));
		if (action === "disable") {
			delete settings.sites[profile.site.id];
			await GM.setValue(AGENT_API_STORAGE_KEY, settings);
			GM.notification({
				text: `AI console API turned off for ${profile.site.name}; its token is revoked.`,
				title: "Markify",
				timeout: 4e3
			});
			return;
		}
		const token = settings.sites[profile.site.id]?.token ?? newAgentToken();
		settings.sites[profile.site.id] = {
			token,
			createdAt: settings.sites[profile.site.id]?.createdAt || new Date().toISOString()
		};
		await GM.setValue(AGENT_API_STORAGE_KEY, settings);
		agentApi.resetLock();
		const installed = profile.site.id !== currentProfile()?.site.id || installAgentApiOnce();
		await GM.setClipboard(token, "text");
		GM.notification({
			text: installed ? `AI console API on for ${profile.site.name}. Token copied; give it to your agent: await markify.connect(token)` : "Token copied, but this page blocks window.markify. Reload and try again.",
			title: "Markify",
			timeout: 6e3
		});
	}
	var loadWatch = async () => await GM.getValue(WATCH_STORAGE_KEY, {});
	var storeWatch = async (siteId, state) => GM.setValue(WATCH_STORAGE_KEY, {
		...await loadWatch(),
		[siteId]: state
	});
	async function toggleWatch(profile) {
		const enabled = !profile.watch?.enabled;
		const overrides = await loadOverrides();
		const site = overrides.sites[profile.site.id];
		await saveOverrides({
			...overrides,
			sites: {
				...overrides.sites,
				[profile.site.id]: {
					...site,
					watch: {
						...site?.watch,
						enabled
					}
				}
			}
		});
		if (enabled) await storeWatch(profile.site.id, {});
		GM.notification({
			text: formatMessage(enabled ? notifications.messages.watch_on : notifications.messages.watch_off, {
				site: profile.site.name,
				minutes: profile.watch?.interval_minutes
			}),
			title: pkg.package.strings.app_title,
			timeout: notifications.timeouts.long
		});
		window.location.reload();
	}
	function startWatch(profile) {
		const watch = profile.watch;
		if (!watch?.enabled) return;
		const site = profile.site.id;
		const signal = new AbortController().signal;
		const load = async () => (await loadWatch())[site] ?? {};
		const tick = () => navigator.locks.request(`${WATCH_STORAGE_KEY}:${site}`, { ifAvailable: true }, async (lock) => {
			if (!lock || !isDue(await load(), watch.interval_minutes, Date.now())) return;
			const state = await runWatchRound(profile, {
				fetcher: createProfileFetcher(profile),
				history: async () => (await getDownloadHistory()).filter((record) => record.site === site),
				export: (hit, abort) => agentHost.exportThread(threadUrl(profile, hit.id), {
					title: hit.title,
					download: false,
					signal: abort
				}),
				save: async (items) => {
					await agentHost.downloadZip(items, "watch");
				},
				delay: (abort) => configuredBatchDelay(abort, profile),
				load,
				store: (state) => storeWatch(site, state).then(() => void 0),
				now: Date.now
			}, signal);
			const text = state.stopped ? formatMessage(notifications.messages.watch_stopped, {
				site: profile.site.name,
				reason: state.stopped.message
			}) : state.saved?.length ? formatMessage(notifications.messages.watch_saved, {
				site: profile.site.name,
				count: state.saved.length,
				titles: state.saved.map((item) => item.title).join(", ")
			}) : "";
			if (text) GM.notification({
				text,
				title: pkg.package.strings.app_title,
				timeout: notifications.timeouts.long
			});
		}).catch((error) => console.error("[Markify] Watch round failed", error));
		tick();
		setInterval(() => void tick(), 6e4);
	}
	function threadUrl(profile, id) {
		const template = profile.metadata?.source_url;
		return template ? interpolate(template, {
			base_url: profile.site.base_url,
			thread_id: id,
			topic_id: id
		}) : void 0;
	}
	function openHistory() {
		const builtIn = Object.values(compiledConfig.adapters);
		const profileFor = (siteId) => getProfiles()[siteId] ?? compiledConfig.adapters[siteId];
		return showHistory({
			profiles: builtIn,
			currentSiteId: currentProfile()?.site.id,
			history: getDownloadHistory,
			check: (siteId, id) => fetchThreadState(id, createProfileFetcher(profileFor(siteId)), profileFor(siteId)),
			recordCheck: (siteId, id, state) => recordCheck(id, siteId, state),
			async redownload(record) {
				const url = threadUrl(profileFor(record.site), record.id);
				if (!url) throw new Error(`${record.site} has no thread URL template`);
				const { filename } = await agentHost.exportThread(url, {
					title: record.title,
					download: true
				});
				GM.notification({
					text: formatMessage(notifications?.messages?.download_success || "Downloaded {filename}", { filename }),
					title: "Markify",
					timeout: 3e3
				});
			},
			async remove(siteId, id) {
				await removeDownload(id, siteId);
				const route = routeFor(window.location.href);
				if (route?.profileId === siteId && route.id === id) {
					threadMark?.clear();
					threadMark = void 0;
				}
				activeBatchManager?.refresh();
			},
			sourceUrl: (siteId, id) => threadUrl(profileFor(siteId), id),
			delay: (signal) => pause(notifications.delays.update_check, signal),
			notify: (text) => {
				GM.notification({
					text,
					title: "Markify",
					timeout: 3e3
				});
			},
			async exportHistory() {
				const backup = await exportHistory();
				initiateDownload(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }), `markify-download-history-${formatDate()}.json`);
				return backup.records.length;
			},
			importHistory: (text) => importHistory(text)
		});
	}
	function parseSettingsBackup(text) {
		const value = JSON.parse(text);
		if (isHistoryBackup(value)) throw new Error(t$1("This is a download history backup, not settings. Import it on the 📜 Download History page.", "这是下载记录备份，不是设置。请在“📜 下载记录”页面导入。"));
		return value;
	}
	function openSettings() {
		const builtIn = Object.values(compiledConfig.adapters);
		return showSettings({
			profiles: builtIn,
			currentSiteId: builtIn.find((profile) => profile.site.origins.includes(window.location.origin))?.site.id,
			loadOverrides,
			saveOverrides,
			exportSettings,
			importSettings,
			hidden: async (siteId) => hiddenThreads(await loadMarks(), siteId),
			hiddenListMax: ui.ui.hidden.list_max,
			openList,
			showAgain: (thread) => markThread(thread.site, thread.id, thread.title, false),
			threadUrl: (siteId, id) => threadUrl(compiledConfig.adapters[siteId], id),
			agentEnabled: async (siteId) => !!await agentHost.token(siteId),
			agentCopyToken: (siteId) => agentApiMenu("token", getProfiles()[siteId] ?? compiledConfig.adapters[siteId]),
			agentRevoke: (siteId) => agentApiMenu("disable", getProfiles()[siteId] ?? compiledConfig.adapters[siteId]),
			history: getDownloadHistory,
			clearHistory: (siteId) => siteId ? clearSiteHistory(siteId) : clearHistory(),
			async resetButtonPosition() {
				await GM.deleteValue("markify_button_x");
				await GM.deleteValue("markify_button_y");
				const toolbar = document.querySelector("#markify-container");
				if (toolbar) Object.assign(toolbar.style, {
					left: "",
					top: ui?.ui?.position?.default_top || "20px",
					right: ui?.ui?.position?.default_right || "20px"
				});
			},
			copy: (text) => GM.setClipboard(text, "text"),
			notify: (text) => {
				GM.notification({
					text,
					title: pkg?.package?.strings?.app_title || "Markify",
					timeout: notifications?.timeouts?.short || 2e3
				});
			},
			reload: () => window.location.reload(),
			openHistory: () => {
				openHistory();
			}
		});
	}
	(async function main() {
		if (document.readyState === "loading") await new Promise((resolve) => {
			document.addEventListener("DOMContentLoaded", resolve);
		});
		await initializeConfig();
		configureHistoryProfiles(Object.values(getProfiles()));
		GM.registerMenuCommand(pkg?.package?.menu?.settings || "⚙️ Settings", () => {
			openSettings().catch((error) => console.error("[Markify] Settings failed to open", error));
		});
		GM.registerMenuCommand(pkg?.package?.menu?.stats || "📊 View Stats", async () => {
			const count = await GM.getValue("markify_stats", 0);
			const { getDownloadStats } = await Promise.resolve().then(() => download_history_exports);
			const stats = await getDownloadStats();
			GM.notification({
				text: formatMessage(notifications?.messages?.stats_summary || "Total: {total} | Single: {single} | Batch: {batch} | Tracked: {tracked}", {
					total: count,
					single: stats.single,
					batch: stats.batch,
					tracked: stats.total
				}),
				title: pkg?.package?.strings?.app_title_stats || "Markify Stats",
				timeout: notifications?.timeouts?.long || 5e3
			});
		});
		GM.registerMenuCommand(pkg?.package?.menu?.history || "📜 Download History", () => openHistory().catch((error) => console.error("[Markify] History failed to open", error)));
		GM.registerMenuCommand(pkg?.package?.menu?.clear_history || "🗑️ Clear History", async () => {
			if (confirm(notifications?.messages?.clear_history_confirm || "Clear download history?")) {
				const { clearHistory } = await Promise.resolve().then(() => download_history_exports);
				await clearHistory();
				GM.notification({
					text: notifications?.messages?.history_cleared || "History cleared",
					title: pkg?.package?.strings?.app_title || "Markify",
					timeout: notifications?.timeouts?.short || 2e3
				});
			}
		});
		GM.registerMenuCommand(pkg?.package?.menu?.reset_stats || "🔄 Reset Stats", async () => {
			await GM.setValue("markify_stats", 0);
			GM.notification({
				text: notifications?.messages?.stats_reset || "Stats reset",
				title: pkg?.package?.strings?.app_title || "Markify",
				timeout: notifications?.timeouts?.short || 2e3
			});
		});
		GM.registerMenuCommand("📤 Export Configuration", async () => {
			await GM.setClipboard(await exportSettings(await loadOverrides()), "text");
			GM.notification({
				text: "Settings copied to the clipboard. The download history is not included: export it on the Download History page.",
				title: "Markify",
				timeout: 4e3
			});
		});
		GM.registerMenuCommand("📥 Import Configuration", async () => {
			const value = prompt("Paste exported Markify configuration JSON:");
			if (!value) return;
			try {
				await importSettings(parseSettingsBackup(value));
				GM.notification({
					text: "Configuration saved. Reloading the page.",
					title: "Markify",
					timeout: 2e3
				});
				window.location.reload();
			} catch (error) {
				GM.notification({
					text: `Invalid configuration: ${error instanceof Error ? error.message : String(error)}`,
					title: "Markify",
					timeout: 5e3
				});
			}
		});
		GM.registerMenuCommand("↩️ Reset Current Site Configuration", async () => {
			const route = routeFor(window.location.href);
			if (!route) return;
			await resetOverridesForSite(route.profileId);
			GM.notification({
				text: `Reset ${route.profileId} configuration. Reloading the page.`,
				title: "Markify",
				timeout: 2e3
			});
			window.location.reload();
		});
		GM.registerMenuCommand("🤖 AI Console API: copy token (turns it on for this site)", () => agentApiMenu("token"));
		GM.registerMenuCommand("🤖 AI Console API: turn off and revoke token (this site)", () => agentApiMenu("disable"));
		const agentSite = currentProfile();
		if (agentSite && await agentHost.token(agentSite.site.id)) installAgentApiOnce();
		if (agentSite?.hide.enabled) GM.registerMenuCommand(pkg.package.menu.hide_thread, () => toggleHidden().catch((error) => console.error("[Markify] Hiding the thread failed", error)));
		if (agentSite?.watch) GM.registerMenuCommand(agentSite.watch.enabled ? pkg.package.menu.watch_off : pkg.package.menu.watch_on, () => toggleWatch(agentSite));
		await createDownloadButton();
		new NavigationController({
			window,
			resolve: (url) => {
				const route = classifyRegistryRoute(url, getProfiles());
				if (!route) return null;
				return {
					...route,
					pollMs: getProfiles()[route.profileId].runtime.poll_ms
				};
			},
			onRoute: (route) => {
				activateRoute(route).catch((error) => console.error("[Markify] Route activation failed", error));
			},
			onError: (error) => console.error("[Markify] Route classification failed", error)
		}).start();
		if (agentSite) startWatch(agentSite);
		console.log("[Markify] Ready.");
	})();
})();
