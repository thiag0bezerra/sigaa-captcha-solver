import type { ESLint, Rule } from 'eslint';

const MESSAGE_ID = 'forbidden';

function create(context: Rule.RuleContext): Rule.RuleListener {
  return {
    Program(): void {
      for (const comment of context.sourceCode.getAllComments()) {
        if (comment.loc) {
          context.report({ loc: comment.loc, messageId: MESSAGE_ID });
        }
      }
    },
  };
}

const noComments: Rule.RuleModule = {
  create,
  meta: {
    docs: { description: 'Proíbe qualquer comentário no código.' },
    messages: {
      [MESSAGE_ID]: 'Comentários são proibidos neste projeto; use nomes expressivos e tipos.',
    },
    schema: [],
    type: 'problem',
  },
};

const plugin: ESLint.Plugin = { meta: { name: 'project' }, rules: { 'no-comments': noComments } };

export default plugin;
