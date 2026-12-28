"use client";

import { useState } from "react";
import Image from "next/image";
import { ThumbsUp, ThumbsDown, ChevronDown, ChevronUp } from "lucide-react";
import { commentsData, type Comment } from "@/lib/data";

function CommentItem({ comment }: { comment: Comment }) {
  const [showReplies, setShowReplies] = useState(false);

  return (
    <div className="flex gap-3 mb-4">
      <Image
        src={comment.avatar}
        alt={comment.author}
        width={40}
        height={40}
        className="rounded-full shrink-0 w-10 h-10"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-medium">{comment.author}</span>
          <span className="text-xs text-text-secondary">{comment.time}</span>
        </div>
        <p className="text-sm mt-1">{comment.text}</p>
        <div className="flex items-center gap-4 mt-2">
          <button className="flex items-center gap-1 text-text-secondary hover:text-foreground transition-colors">
            <ThumbsUp size={14} />
            <span className="text-xs">{comment.likes}</span>
          </button>
          <button className="text-text-secondary hover:text-foreground transition-colors">
            <ThumbsDown size={14} />
          </button>
          <button className="text-xs text-text-secondary hover:text-foreground font-medium transition-colors">
            Reply
          </button>
        </div>

        {comment.replies && comment.replies.length > 0 && (
          <div className="mt-2">
            <button
              onClick={() => setShowReplies(!showReplies)}
              className="flex items-center gap-1 text-yt-blue text-sm font-medium hover:bg-yt-blue/10 px-2 py-1 rounded-full transition-colors"
            >
              {showReplies ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              {comment.replies.length} {comment.replies.length === 1 ? "reply" : "replies"}
            </button>
            {showReplies && (
              <div className="mt-2 pl-2">
                {comment.replies.map((reply) => (
                  <CommentItem key={reply.id} comment={reply} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function CommentSection() {
  const [commentText, setCommentText] = useState("");

  return (
    <div className="mt-6">
      <h3 className="text-base font-medium mb-6">
        {commentsData.length} Comments
      </h3>

      {/* Add comment */}
      <div className="flex gap-3 mb-8">
        <div className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center text-sm font-medium shrink-0">
          U
        </div>
        <div className="flex-1">
          <input
            type="text"
            placeholder="Add a comment..."
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            className="w-full bg-transparent border-b border-border pb-1 outline-none text-sm placeholder-text-secondary focus:border-foreground transition-colors"
          />
          {commentText && (
            <div className="flex justify-end gap-2 mt-2">
              <button
                onClick={() => setCommentText("")}
                className="px-4 py-2 text-sm font-medium rounded-full hover:bg-surface-hover transition-colors"
              >
                Cancel
              </button>
              <button className="px-4 py-2 text-sm font-medium rounded-full bg-yt-blue text-black hover:bg-yt-blue/90 transition-colors">
                Comment
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Comments list */}
      <div>
        {commentsData.map((comment) => (
          <CommentItem key={comment.id} comment={comment} />
        ))}
      </div>
    </div>
  );
}
