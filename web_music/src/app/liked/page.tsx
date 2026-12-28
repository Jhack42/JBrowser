import { redirect } from "next/navigation";

export default function LikedRedirect() {
	redirect("/playlist?list=LM");
}
