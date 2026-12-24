/**
 * Blogs image upload / delete / promote.
 *
 * These are the write paths behind the Research Blog composer:
 *
 *   uploadContentImageAction  -> uploads a client-compressed file to Supabase
 *                             Storage under the uploader's own draft folder
 *   deleteDraftContentImage   -> removes a draft object, refusing anything that
 *                             is not inside the caller's own draft folder
 *   promoteContentImages      -> copies drafts to the published folder and
 *                             rewrites the HTML body to the published URLs
 *
 * The security-relevant behaviour is the folder scoping: a user must never be
 * able to delete (or publish) an object that belongs to somebody else, and the
 * size ceilings must hold on the server even though the browser compresses
 * first.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  uploadContentImageAction,
  deleteDraftContentImage,
} from "@/app/actions/content-images";
import { promoteContentImages, findRemovedImagePaths } from "@/lib/content-images";

const USER = "u-author";
const OTHER = "u-stranger";
const SUPABASE_URL = "https://storage.test";

let mockCurrentUser: { id: string } | null = null;
let mockFrozen = false;

vi.mock("@/lib/auth", () => ({
  getActiveUser: vi.fn(async () => {
    if (!mockCurrentUser) throw new Error("Not logged in");
    if (mockFrozen) {
      return { frozen: true, message: "Your account is frozen." };
    }
    return { frozen: false, user: mockCurrentUser };
  }),
  requireCurrentUser: vi.fn(async () => {
    if (!mockCurrentUser) throw new Error("Not logged in");
    return mockCurrentUser;
  }),
}));

const uploadContentImage = vi.fn(
  async ({
    userId,
    buffer,
    fileName,
    kind,
  }: {
    userId: string;
    buffer: Buffer;
    fileName: string;
    kind: string;
    fileType: string;
  }) => ({
    url: `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${userId}/drafts/${kind}/uuid/${fileName}`,
    path: `users/${userId}/drafts/${kind}/uuid/${fileName}`,
    bytes: buffer.length,
  }),
);

const deleteContentImagePaths = vi.fn(async (_paths: string[]) => { });
const publishContentImage = vi.fn(
  async ({ userId, draftPath, kind, ownerId }: { userId: string; draftPath: string; kind: string; ownerId?: string }) =>
    `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${ownerId ?? userId}/published/${kind}/${draftPath.split("/").slice(-2).join("/")}`,
);

vi.mock("@/lib/supabase-storage", () => ({
  CONTENT_IMAGE_BUCKET: "content-images",
  uploadContentImage: (args: Parameters<typeof uploadContentImage>[0]) =>
    uploadContentImage(args),
  deleteContentImagePaths: (paths: string[]) => deleteContentImagePaths(paths),
  publishContentImage: (args: Parameters<typeof publishContentImage>[0]) =>
    publishContentImage(args),
  extractCoverImagePath: (url: string | null | undefined) => {
    if (!url) return null;
    const match = url.match(/\/public\/content-images\/(.+)$/);
    // The real helper decodes the percent-encoded public URL back to the key.
    return match ? decodeURIComponent(match[1]) : null;
  },
  extractContentImageUrlsFromHtml: (html: string) => {
    const refs: { url: string; path: string }[] = [];
    const regex = /<img[^>]+src="([^"]*storage\/v1\/object\/public\/content-images\/[^"]+)"/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null) {
      const url = match[1];
      const path = url.match(/\/public\/content-images\/(.+)$/);
      if (path) refs.push({ url, path: decodeURIComponent(path[1]) });
    }
    return refs;
  },
  extractContentImagePathsFromHtml: (html: string) => {
    const refs: { url: string; path: string }[] = [];
    const regex = /<img[^>]+src="([^"]*storage\/v1\/object\/public\/content-images\/[^"]+)"/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null) {
      const url = match[1];
      const path = url.match(/\/public\/content-images\/(.+)$/);
      if (path) refs.push({ url, path: decodeURIComponent(path[1]) });
    }
    return refs.map((r) => r.path);
  },
}));

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_STORED_BYTES = 500 * 1024;

function imageFile(
  bytes: number,
  type = "image/png",
  name = "photo.png",
): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

function formWith(file: File): FormData {
  const fd = new FormData();
  fd.append("file", file);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCurrentUser = { id: USER };
  mockFrozen = false;
});

describe("uploadContentImageAction", () => {
  it("uploads an image into the caller's own draft folder", async () => {
    const result = await uploadContentImageAction(
      formWith(imageFile(1024)),
      "article-cover",
    );

    expect(result).not.toHaveProperty("success");
    expect(uploadContentImage).toHaveBeenCalledTimes(1);
    const args = uploadContentImage.mock.calls[0][0];
    expect(args.userId).toBe(USER);
    expect(args.kind).toBe("article-cover");
    expect(args.fileName).toBe("photo.png");
    expect(args.fileType).toBe("image/png");
    expect(args.buffer.length).toBe(1024);
  });

  it("passes the real MIME type so Storage stores it as an image", async () => {
    await uploadContentImageAction(formWith(imageFile(64, "image/jpeg", "a.jpg")), "article-inline");

    expect(uploadContentImage.mock.calls[0][0].fileType).toBe("image/jpeg");
  });

  it("rejects a non-image file type without reporting to Sentry", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await uploadContentImageAction(
      formWith(new File(["hello"], "note.txt", { type: "text/plain" })),
      "article-cover",
    );

    expect(result).toMatchObject({ success: false, error: "Unsupported image type" });
    expect(uploadContentImage).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("rejects a file over the raw 5 MB ceiling", async () => {
    const result = await uploadContentImageAction(
      formWith(imageFile(MAX_FILE_BYTES + 1)),
      "article-cover",
    );

    expect(result).toMatchObject({ success: false });
    expect(uploadContentImage).not.toHaveBeenCalled();
  });

  it("rejects a file over the stored-byte budget even when it is under the raw ceiling", async () => {
    const result = await uploadContentImageAction(
      formWith(imageFile(MAX_STORED_BYTES + 1)),
      "article-cover",
    );

    expect(result).toMatchObject({ success: false });
    expect(uploadContentImage).not.toHaveBeenCalled();
  });

  it("rejects a request with no file at all", async () => {
    const result = await uploadContentImageAction(new FormData(), "article-cover");

    expect(result).toMatchObject({ success: false });
    expect(uploadContentImage).not.toHaveBeenCalled();
  });

  it("refuses a frozen account", async () => {
    mockFrozen = true;

    const result = await uploadContentImageAction(formWith(imageFile(64)), "article-cover");

    expect(result).toMatchObject({ success: false });
    expect(uploadContentImage).not.toHaveBeenCalled();
  });

  it("allows a frozen account when the caller opts in", async () => {
    mockFrozen = true;

    const result = await uploadContentImageAction(formWith(imageFile(64)), "article-cover", {
      allowFrozen: true,
    });

    expect(result).not.toHaveProperty("success");
    expect(uploadContentImage).toHaveBeenCalledTimes(1);
  });
});

describe("deleteDraftContentImage", () => {
  it("is a no-op for a null url", async () => {
    await expect(deleteDraftContentImage(null)).resolves.toBe(true);
    expect(deleteContentImagePaths).not.toHaveBeenCalled();
  });

  it("deletes an object inside the caller's own draft folder", async () => {
    const url = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/drafts/cover/uuid/photo.png`;

    await expect(deleteDraftContentImage(url)).resolves.toBe(true);
    expect(deleteContentImagePaths).toHaveBeenCalledWith([
      `users/${USER}/drafts/cover/uuid/photo.png`,
    ]);
  });

  it("refuses to delete an object in another user's folder", async () => {
    const url = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${OTHER}/drafts/cover/uuid/photo.png`;

    await expect(deleteDraftContentImage(url)).resolves.toBe(false);
    expect(deleteContentImagePaths).not.toHaveBeenCalled();
  });

  it("refuses to delete an already-published object", async () => {
    const url = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/published/cover/photo.png`;

    await expect(deleteDraftContentImage(url)).resolves.toBe(false);
    expect(deleteContentImagePaths).not.toHaveBeenCalled();
  });
});

describe("findRemovedImagePaths", () => {
  const img = (path: string) =>
    `<img src="${SUPABASE_URL}/storage/v1/object/public/content-images/${path}" />`;

  it("reports nothing when the body did not change", () => {
    const body = `<p>a</p>${img(`users/${USER}/published/inline/fig.png`)}`;

    expect(findRemovedImagePaths(body, body)).toEqual([]);
  });

  it("reports an inline image that was deleted from the body", () => {
    const oldBody = `<p>a</p>${img(`users/${USER}/published/inline/fig.png`)}`;
    const newBody = "<p>a</p>";

    expect(findRemovedImagePaths(oldBody, newBody)).toEqual([
      `users/${USER}/published/inline/fig.png`,
    ]);
  });

  it("keeps an image that is still in the body", () => {
    const kept = img(`users/${USER}/published/inline/fig.png`);
    const oldBody = `${kept}<p>a</p>`;
    const newBody = `<p>a</p>${kept}`;

    expect(findRemovedImagePaths(oldBody, newBody)).toEqual([]);
  });

  it("reports only the image that was removed when one of two is deleted", () => {
    const keep = img(`users/${USER}/published/inline/keep.png`);
    const drop = img(`users/${USER}/published/inline/drop.png`);

    expect(findRemovedImagePaths(keep + drop, keep)).toEqual([
      `users/${USER}/published/inline/drop.png`,
    ]);
  });

  it("recognises a legacy escaped image as removed", () => {
    const oldBody = `&lt;img src="${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/published/inline/fig.png" /&gt;`;

    expect(findRemovedImagePaths(oldBody, "<p>a</p>")).toEqual([
      `users/${USER}/published/inline/fig.png`,
    ]);
  });

  it("does not treat a legacy escaped image as newly added", () => {
    const body = `&lt;img src="${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/published/inline/fig.png" /&gt;`;

    expect(findRemovedImagePaths(body, body)).toEqual([]);
  });
});

describe("promoteContentImages", () => {
  /** Narrows the result, failing the test on an unexpected failure. */
  async function promoteOrFail(
    args: Parameters<typeof promoteContentImages>[0],
  ) {
    const result = await promoteContentImages(args);
    if (!result.ok) throw new Error(`promote failed: ${result.error}`);
    return result;
  }

  it("publishes the cover image and returns the published url", async () => {
    const coverUrl = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/drafts/cover/uuid/photo.png`;

    const result = await promoteOrFail({
      coverKind: "article-cover",
      imageUrl: coverUrl,
      html: "<p>hello</p>",
      userId: USER,
    });

    expect(publishContentImage).toHaveBeenCalledWith({
      userId: USER,
      draftPath: `users/${USER}/drafts/cover/uuid/photo.png`,
      kind: "article-cover",
    });
    expect(result.coverUrl).toBe(
      `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/published/article-cover/uuid/photo.png`,
    );
    expect(result.publishedHtml).toBe("<p>hello</p>");
  });

  it("promotes a file name that the public URL percent-encodes", async () => {
    // A browser-saved JPEG arrives as `download (2).jpeg`; getPublicUrl
    // addresses it as `download%20(2).jpeg`, but Storage copy/remove take the
    // RAW key. Handing them the encoded one fails with "Object not found".
    const coverUrl = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/drafts/cfp-cover/uuid/download%20(2).jpeg`;

    await promoteOrFail({
      coverKind: "cfp-cover",
      imageUrl: coverUrl,
      html: "<p>hello</p>",
      userId: USER,
    });

    expect(publishContentImage).toHaveBeenCalledWith({
      userId: USER,
      draftPath: `users/${USER}/drafts/cfp-cover/uuid/download (2).jpeg`,
      kind: "cfp-cover",
    });
  });

  it("leaves a non-Supabase cover url untouched", async () => {
    const result = await promoteOrFail({
      coverKind: "article-cover",
      imageUrl: "https://res.cloudinary.com/demo/image/upload/old.jpg",
      html: "<p>hello</p>",
      userId: USER,
    });

    expect(result.coverUrl).toBe("https://res.cloudinary.com/demo/image/upload/old.jpg");
    expect(publishContentImage).not.toHaveBeenCalled();
  });

  it("does not re-publish an already published cover image", async () => {
    // Editing an article without replacing the cover sends the PUBLISHED url
    // back. Re-copying it onto its own published path fails with
    // "The resource already exists", so it must be left alone.
    const publishedCover = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/published/cover/photo.png`;

    const result = await promoteOrFail({
      coverKind: "article-cover",
      imageUrl: publishedCover,
      html: "<p>hello</p>",
      userId: USER,
    });

    expect(publishContentImage).not.toHaveBeenCalled();
    expect(result.coverUrl).toBe(publishedCover);
  });

  it("does not re-publish an inline image that is already published", async () => {
    const publishedSrc = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/published/inline/fig.png`;
    const html = `<img src="${publishedSrc}" alt="fig" />`;

    const result = await promoteOrFail({
      coverKind: "article-cover",
      inlineKind: "article-inline",
      imageUrl: null,
      html,
      userId: USER,
    });

    expect(publishContentImage).not.toHaveBeenCalled();
    expect(result.publishedHtml).toBe(html);
  });

  it("rewrites inline draft image urls in the body to their published urls", async () => {
    const draftSrc = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/drafts/inline/uuid/fig.png`;
    const html = `<p>before</p><img src="${draftSrc}" alt="fig" />`;

    const result = await promoteOrFail({
      coverKind: "article-cover",
      inlineKind: "article-inline",
      imageUrl: null,
      html,
      userId: USER,
    });

    expect(publishContentImage).toHaveBeenCalledWith({
      userId: USER,
      draftPath: `users/${USER}/drafts/inline/uuid/fig.png`,
      kind: "article-inline",
    });
    expect(result.publishedHtml).not.toContain("/drafts/");
    expect(result.publishedHtml).toContain(
      `/published/article-inline/uuid/fig.png`,
    );
    expect(result.publishedHtml).toContain("<p>before</p>");
  });

  it("returns a null cover when no image was supplied", async () => {
    const result = await promoteOrFail({
      coverKind: "article-cover",
      imageUrl: null,
      html: "<p>hello</p>",
      userId: USER,
    });

    expect(result.coverUrl).toBeNull();
    expect(result.publishedHtml).toBe("<p>hello</p>");
  });

  it("returns a failure instead of throwing when Storage rejects the copy", async () => {
    // A stale bucket policy made every promote fail with an RLS error, which
    // surfaced as an opaque 500 on submit. It must come back as a normal
    // failure so the action can tell the user something.
    const coverUrl = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${USER}/drafts/cover/uuid/photo.png`;
    publishContentImage.mockRejectedValueOnce(
      new Error(
        "Failed to publish image: new row violates row-level security policy",
      ),
    );
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { });

    const result = await promoteContentImages({
      coverKind: "article-cover",
      imageUrl: coverUrl,
      html: "<p>hello</p>",
      userId: USER,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeTruthy();
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("refuses to promote a cover draft owned by another user", async () => {
    // The cover URL is client supplied. RLS would reject the copy anyway, but
    // the ownership rule belongs in the code, like the inline-image branch.
    const foreignCover = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${OTHER}/drafts/cover/uuid/photo.png`;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { });

    const result = await promoteContentImages({
      coverKind: "article-cover",
      imageUrl: foreignCover,
      html: "<p>hello</p>",
      userId: USER,
    });

    expect(publishContentImage).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    errorSpy.mockRestore();
  });

  it("promotes a draft that is already stored on the row, even for another uploader", async () => {
    // Venues are co-edited: an admin provisions the venue and uploads the
    // cover, the Editor-in-Chief later saves an unrelated field. The value
    // comes from the database row, not the form, so it is trusted.
    const storedDraft = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${OTHER}/drafts/venue-cover/uuid/cover.png`;

    const result = await promoteOrFail({
      coverKind: "venue-cover",
      imageUrl: storedDraft,
      html: "",
      userId: USER,
      storedImageUrl: storedDraft,
    });

    expect(publishContentImage).toHaveBeenCalledWith({
      userId: USER,
      draftPath: `users/${OTHER}/drafts/venue-cover/uuid/cover.png`,
      kind: "venue-cover",
      ownerId: OTHER,
    });
    expect(result.coverUrl).toContain(`/users/${OTHER}/published/venue-cover/`);
  });

  it("still refuses a foreign draft that is not the value stored on the row", async () => {
    // The stored-url exemption must not become "any draft is allowed": a
    // crafted form can pick a path, but it cannot make that path equal to the
    // row's existing cover unless the row already referenced it.
    const storedDraft = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${OTHER}/drafts/venue-cover/uuid/mine.png`;
    const crafted = `${SUPABASE_URL}/storage/v1/object/public/content-images/users/${OTHER}/drafts/avatar/uuid/victim.png`;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { });

    const result = await promoteContentImages({
      coverKind: "venue-cover",
      imageUrl: crafted,
      html: "",
      userId: USER,
      storedImageUrl: storedDraft,
    });

    expect(publishContentImage).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    errorSpy.mockRestore();
  });
});
