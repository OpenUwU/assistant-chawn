/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";

const ANSWERS_EN = [
	"It is certain.",
	"It is decidedly so.",
	"Without a doubt.",
	"Yes — definitely.",
	"You may rely on it.",
	"As I see it, yes.",
	"Most likely.",
	"Outlook good.",
	"Yes.",
	"Signs point to yes.",
	"Reply hazy, try again.",
	"Ask again later.",
	"Better not tell you now.",
	"Cannot predict now.",
	"Concentrate and ask again.",
	"Don't count on it.",
	"My reply is no.",
	"My sources say no.",
	"Outlook not so good.",
	"Very doubtful.",
];

const ANSWERS_ES = [
	"Es seguro.",
	"Definitivamente es así.",
	"Sin duda alguna.",
	"Sí, definitivamente.",
	"Puedes confiar en ello.",
	"Como yo lo veo, sí.",
	"Lo más probable.",
	"Las perspectivas son buenas.",
	"Sí.",
	"Las señales apuntan a que sí.",
	"Respuesta confusa, intenta de nuevo.",
	"Pregunta de nuevo más tarde.",
	"Mejor no decírtelo ahora.",
	"No se puede predecir ahora.",
	"Concéntrate y pregunta de nuevo.",
	"No cuentes con ello.",
	"Mi respuesta es no.",
	"Mis fuentes dicen que no.",
	"Las perspectivas no son tan buenas.",
	"Muy dudoso.",
];

const command: Command = {
	data: slashCommand(["fun", "8ball"], "Ask the magic 8-ball a question.", [
		stringOption("question", "Your question", true, { maxLength: 300 }),
	]),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const question = (getStringOption(interaction, "question") ?? "").trim();
		if (!question) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.eightBall.empty"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const safeQuestion =
			question.length > 300 ? `${question.slice(0, 297)}...` : question;
		const answers = locale === "es" ? ANSWERS_ES : ANSWERS_EN;
		const answer = answers[Math.floor(Math.random() * answers.length)];
		const content =
			`**${t(locale, "fun.eightBall.question")}:** ${safeQuestion}\n**${t(locale, "fun.eightBall.answer")}:** ${answer}`.slice(
				0,
				2000,
			);

		await editReply(interaction, client, {
			content,
		});
	},
};

export default command;
