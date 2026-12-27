import { Audio } from "expo-av";
import { mobileApi } from "./api";

let activeSound: Audio.Sound | null = null;
let activeRecording: Audio.Recording | null = null;

export async function startNativeRecording(): Promise<void> {
  const perm = await Audio.requestPermissionsAsync();
  if (!perm.granted) {
    throw new Error("Microphone permission is required to speak expenses.");
  }
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: true,
    playsInSilentModeIOS: true,
  });
  const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
  activeRecording = recording;
}

export async function stopNativeRecording(): Promise<string> {
  if (!activeRecording) {
    throw new Error("No active recording");
  }
  const rec = activeRecording;
  activeRecording = null;
  await rec.stopAndUnloadAsync();
  await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
  const uri = rec.getURI();
  if (!uri) throw new Error("Recording file URI unavailable");
  return uri;
}

export async function playBase64AudioNative(audioBase64: string, mimeType = "audio/wav"): Promise<void> {
  if (activeSound) {
    await activeSound.unloadAsync().catch(() => {});
    activeSound = null;
  }
  await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
  const { sound } = await Audio.Sound.createAsync(
    { uri: `data:${mimeType};base64,${audioBase64}` },
    { shouldPlay: true }
  );
  activeSound = sound;
}

export async function speakWithSarvamNative(
  text: string,
  languageCode: string,
  persona: string
): Promise<void> {
  const res = await mobileApi.tts(text, languageCode, persona);
  await playBase64AudioNative(res.audio_base64, res.mime_type);
}
