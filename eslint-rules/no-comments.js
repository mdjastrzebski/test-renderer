import path from "node:path";
import ts from "typescript";

const NO_COMMENTS_RULE_ID = "local/no-comments";
const DISABLE_REASON_RULE_ID = "local/no-comments-disable-reason";
const DISABLE_DIRECTIVE = /^eslint-disable(?:-next-line|-line)?(?:\s|$)/u;
const ENABLE_DIRECTIVE = /^eslint-enable(?:\s|$)/u;
const TS_DIRECTIVE = /^@ts-(?:expect-error|ignore|nocheck)(?:\s|$)/u;
const TRIPLE_SLASH_REFERENCE = /^\/\s*<reference\s/u;
const DIRECTIVE_DESCRIPTION_SEPARATOR = /\s-{2,}\s/u;

const publicStartsByProgram = new WeakMap();

function getDirectiveParts(comment) {
  const text = comment.value.trim();
  const [directive, ...description] = text.split(DIRECTIVE_DESCRIPTION_SEPARATOR);
  return { directive: directive.trim(), description: description.join(" ").trim() };
}

function isReasonlessDisableOfNoComments(comment) {
  if (comment.type === "Shebang") {
    return false;
  }

  const { directive, description } = getDirectiveParts(comment);
  if (!DISABLE_DIRECTIVE.test(directive) || description !== "") {
    return false;
  }

  const ruleList = directive.replace(/^\S+/u, "").trim();
  if (ruleList === "") {
    return true;
  }

  return ruleList
    .split(",")
    .map((ruleId) => ruleId.trim())
    .some((ruleId) => ruleId === NO_COMMENTS_RULE_ID || ruleId === DISABLE_REASON_RULE_ID);
}

function isToolDirective(comment) {
  const text = comment.value.trim();
  if (DISABLE_DIRECTIVE.test(text) || ENABLE_DIRECTIVE.test(text) || TS_DIRECTIVE.test(text)) {
    return true;
  }

  return comment.type === "Line" && TRIPLE_SLASH_REFERENCE.test(comment.value);
}

function isJsDoc(comment) {
  return comment.type === "Block" && comment.value.startsWith("*") && comment.value !== "*";
}

function addStart(startsByFile, node) {
  const fileName = node.getSourceFile().fileName;
  let starts = startsByFile.get(fileName);
  if (starts === undefined) {
    starts = new Set();
    startsByFile.set(fileName, starts);
  }

  starts.add(node.getStart());
}

function addTypeMembers(startsByFile, typeNode) {
  if (typeNode === undefined) {
    return;
  }

  if (ts.isTypeLiteralNode(typeNode)) {
    addMembers(startsByFile, typeNode.members);
  } else if (ts.isUnionTypeNode(typeNode) || ts.isIntersectionTypeNode(typeNode)) {
    for (const type of typeNode.types) {
      addTypeMembers(startsByFile, type);
    }
  } else if (ts.isParenthesizedTypeNode(typeNode)) {
    addTypeMembers(startsByFile, typeNode.type);
  }
}

function addMembers(startsByFile, members) {
  for (const member of members) {
    addStart(startsByFile, member);
    addTypeMembers(startsByFile, member.type);
  }
}

function addPublicDeclaration(startsByFile, declaration) {
  addStart(startsByFile, declaration);

  if (ts.isVariableDeclaration(declaration)) {
    addStart(startsByFile, declaration.parent.parent);
  } else if (ts.isClassLike(declaration) || ts.isInterfaceDeclaration(declaration)) {
    addMembers(startsByFile, declaration.members);
  } else if (ts.isTypeAliasDeclaration(declaration)) {
    addTypeMembers(startsByFile, declaration.type);
  }
}

function computePublicStarts(program, entryFile) {
  const startsByFile = new Map();
  const entrySourceFile = program.getSourceFile(entryFile);
  if (entrySourceFile === undefined) {
    return startsByFile;
  }

  for (const statement of entrySourceFile.statements) {
    if (ts.isExportDeclaration(statement) || ts.isExportAssignment(statement)) {
      addStart(startsByFile, statement);
    }
  }

  const checker = program.getTypeChecker();
  const moduleSymbol = checker.getSymbolAtLocation(entrySourceFile);
  if (moduleSymbol === undefined) {
    return startsByFile;
  }

  for (const exportedSymbol of checker.getExportsOfModule(moduleSymbol)) {
    const symbol =
      exportedSymbol.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(exportedSymbol)
        : exportedSymbol;

    for (const declaration of symbol.declarations ?? []) {
      addPublicDeclaration(startsByFile, declaration);
    }
  }

  return startsByFile;
}

function getPublicStarts(program, entryFile) {
  let byEntry = publicStartsByProgram.get(program);
  if (byEntry === undefined) {
    byEntry = new Map();
    publicStartsByProgram.set(program, byEntry);
  }

  let startsByFile = byEntry.get(entryFile);
  if (startsByFile === undefined) {
    startsByFile = computePublicStarts(program, entryFile);
    byEntry.set(entryFile, startsByFile);
  }

  return startsByFile;
}

function getPublicStartsInFile(context) {
  const { sourceCode } = context;
  const parserServices = sourceCode.parserServices;
  const program = parserServices?.program;
  if (program == null) {
    return new Set();
  }

  const tsSourceFile = parserServices.esTreeNodeToTSNodeMap?.get(sourceCode.ast);
  if (tsSourceFile === undefined) {
    return new Set();
  }

  const entryFile = path.resolve(context.cwd, context.options[0]?.entry ?? "src/index.ts");
  return getPublicStarts(program, entryFile).get(tsSourceFile.fileName) ?? new Set();
}

export const noCommentsRule = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow comments other than tool directives and JSDoc on the public API.",
    },
    schema: [
      {
        type: "object",
        properties: {
          entry: { type: "string" },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      comment:
        "Comments are not allowed. Only JSDoc on the public API (exports of src/index.ts) and tool directives are permitted.",
    },
  },

  create(context) {
    const { sourceCode } = context;

    return {
      Program() {
        let publicStarts;

        for (const comment of sourceCode.getAllComments()) {
          if (comment.type === "Shebang") {
            continue;
          }

          if (isToolDirective(comment)) {
            continue;
          }

          if (isJsDoc(comment)) {
            publicStarts ??= getPublicStartsInFile(context);
            const nextToken = sourceCode.getTokenAfter(comment);
            if (nextToken !== null && publicStarts.has(nextToken.range[0])) {
              continue;
            }
          }

          context.report({ loc: comment.loc, messageId: "comment" });
        }
      },
    };
  },
};

export const noCommentsDisableReasonRule = {
  meta: {
    type: "suggestion",
    docs: {
      description: `Require a \`-- <reason>\` on eslint-disable directives that disable ${NO_COMMENTS_RULE_ID}.`,
    },
    schema: [],
    messages: {
      missingReason: `Disabling ${NO_COMMENTS_RULE_ID} requires a reason: add \`-- <reason>\` to the directive.`,
    },
  },

  create(context) {
    const { sourceCode } = context;

    return {
      Program() {
        for (const comment of sourceCode.getAllComments()) {
          if (isReasonlessDisableOfNoComments(comment)) {
            context.report({ loc: comment.loc, messageId: "missingReason" });
          }
        }
      },
    };
  },
};

export default {
  meta: { name: "local" },
  rules: {
    "no-comments": noCommentsRule,
    "no-comments-disable-reason": noCommentsDisableReasonRule,
  },
};
