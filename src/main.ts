import "./ui/base.css";
import "./ui/style.css";
import { start } from "./ui/app";
import { claimDraft } from "./ui/storage";
void claimDraft().catch(() => {}).then(start);
