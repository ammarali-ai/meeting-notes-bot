# Roadmap — Voice Transcription

Replace text-chat-only summarization with actual voice transcription.

## Goals
- Join a voice channel on request, record the audio stream, and transcribe it.
- Feed transcript (with speaker diarization) into the existing Gemini pipeline.

## TODO
- [ ] Add `@discordjs/voice` audio receiver in a new `services/voiceRecorder.ts`.
- [ ] Buffer per-user Opus streams to disk in 60 s chunks.
- [ ] Call AssemblyAI (or Whisper large-v3) for async transcription.
- [ ] Map Discord user IDs → display names for speaker labels.
- [ ] Add `/record start|stop` slash commands.
- [ ] Extend webhook payload with `audio_transcript_url` and teach n8n to
      prefer it over text history when present.
- [ ] Privacy: ephemeral consent prompt before recording starts.
