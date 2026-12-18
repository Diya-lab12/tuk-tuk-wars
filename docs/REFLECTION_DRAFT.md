# Reflection (draft: rewrite in your own words)

> This is a scaffold. The bracketed parts are yours to fill in. Nothing here is a real experience until you write it.

**Where I started.** At the beginning of the term, [describe your experience with AI and coding: what you had used, what you thought "AI in a game" meant].

**What I learned about AI.** The biggest shift for me was seeing that "AI" in a product is usually several different things. In Tuk Tuk Wars, the rivals that chase and ambush me are algorithms: utility scores, a state machine and pathfinding, running every frame on the phone. The language model does something different. It writes a coaching report from my real match data, turns a typed wish into one of a fixed set of powers, and comments on the match. [Add your own example of when this clicked.]

**From idea to working product.** The game began as [your starting idea or artifact]. It became a deployed PWA on Vercel with a serverless function for AI calls. [Describe the steps that mattered most to you: the first playable version, deploying, playtesters thinking it was a racing game, adding the tutorial.]

**Prompting, architecture, APIs, agents and RAG.**
- *Prompting:* the most useful instructions were constraints, such as "use only the facts above" and "reply with JSON only", plus a schema.
- *Architecture:* keep slow, metered calls out of the real-time loop and always have a fallback.
- *APIs:* the key belongs on the server; the browser sends facts, not prompts.
- *RAG:* retrieval doesn't need a vector database when the knowledge is small. Keyword scoring with clear ids made it easy to show exactly what the model saw.

[Add what you understood, or misunderstood, along the way.]

**Testing and deployment.** [What you checked yourself on your phone; what peers found; what broke after deploying, such as the cached old version.]

**Challenges.** [Two or three real problems you hit and how you handled them.]

**How my understanding changed.** [Before and after, in one or two sentences.]

**Where I still need to improve.** [Be specific: for example, testing with real users earlier, reading code I didn't write, measuring performance on low-end phones.]

| | Rating |
|---|---|
| Self-rating: understanding (out of 10) | [ ] |
| Self-rating: application (out of 10) | [ ] |
| Faculty rating (out of 10) | [ ] |
