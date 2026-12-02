// Regex lexing for hooks that read a Bash command without a shell parser.

// A heredoc body is file content: prose, prompts, and scripts where a command
// name is data rather than an invocation. Stripping runs before quotes because
// the quoted delimiter (`<<'BRIEF'`) anchors the body.
const HEREDOC_BODY = /<<-?[ \t]*(['"]?)(\w+)\1[\s\S]*?^[ \t]*\2[ \t]*$/gm;

export const QUOTED_SPAN = /'[^']*'|"(?:[^"\\]|\\.)*"/g;

// A run of non-space characters in which a quoted span, spaces included, counts
// as part of the token.
export const TOKEN = /(?:'[^']*'|"(?:[^"\\]|\\.)*"|\S)+/g;

export function stripHeredocs(command: string): string {
  return command.replace(HEREDOC_BODY, " ");
}

// Quote characters delimit the token, they are not part of the word.
export function unquote(token: string): string {
  return token.replaceAll(/['"]/g, "");
}
