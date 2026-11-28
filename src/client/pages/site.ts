import { $, confirmDialog, html, setHtml, showError, toast, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';
import { DEFAULT_BANNER, getImageUrl, getText, HERO_DEFAULTS, MAX_TEXT, resetOverrides, saveImage, saveText, validateImage } from '../lib/site-overrides';

/*
 * "Tampilan Situs": the admin changes the banner photo and texts. Everything is stored in this browser only
 * (IndexedDB + localStorage, see lib/site-overrides.ts); nothing is sent to the server.
 */
await mountApp('site', ['admin']);

const TEXT_KEYS = ['hero_title', 'hero_text'] as const;

setHtml(
  $('#site-body'),
  html`<div class="alert alert-info d-flex gap-2" role="note"><i class="bi bi-info-circle-fill" aria-hidden="true"></i>
      <div>Perubahan di halaman ini hanya tersimpan di browser Anda. Pengunjung lain tetap melihat tampilan bawaan.</div></div>
    <div class="row g-3">
      <div class="col-lg-7"><div class="card h-100">
        <div class="card-header">Foto banner</div>
        <div class="card-body">
          <img src="${DEFAULT_BANNER}" class="preview-img rounded mb-3" id="banner-preview" alt="Pratinjau foto banner yang sedang dipakai" width="1200" height="450" />
          <div class="dropzone" id="banner-drop">
            <i class="bi bi-cloud-arrow-up" aria-hidden="true"></i>
            <p class="mb-2">Seret foto ke sini, atau pilih dari perangkat Anda.</p>
            <div class="text-start">
              <label class="form-label" for="banner-file">Pilih foto banner</label>
              <input type="file" class="form-control" id="banner-file" name="banner" accept="image/jpeg,image/png,image/webp" aria-describedby="banner-help" />
              <div class="form-text" id="banner-help">JPG, PNG, atau WebP, maksimal 2 MB. Foto lebar (misalnya 1600 × 600 piksel) paling pas.</div>
            </div>
          </div>
        </div>
      </div></div>
      <div class="col-lg-5"><form class="card h-100" id="text-form" novalidate>
        <div class="card-header">Teks banner</div>
        <div class="card-body">
          <div class="mb-3">
            <label class="form-label" for="hero_title">Judul</label>
            <input type="text" class="form-control" id="hero_title" name="hero_title" maxlength="${MAX_TEXT}" placeholder="${HERO_DEFAULTS.hero_title}" aria-describedby="text-help" />
          </div>
          <div>
            <label class="form-label" for="hero_text">Keterangan</label>
            <textarea class="form-control" id="hero_text" name="hero_text" rows="3" maxlength="${MAX_TEXT}" placeholder="${HERO_DEFAULTS.hero_text}" aria-describedby="text-help"></textarea>
            <div class="form-text" id="text-help">Maksimal ${MAX_TEXT} karakter. Biarkan kosong untuk memakai teks bawaan. Teks tampil di dasbor dan halaman masuk.</div>
          </div>
        </div>
        <div class="card-footer bg-transparent text-end"><button type="submit" class="btn btn-primary" id="text-submit">Simpan teks</button></div>
      </form></div>
    </div>`,
);

const preview = $<HTMLImageElement>('#banner-preview')!;
const drop = $('#banner-drop')!;
const fileInput = $<HTMLInputElement>('#banner-file')!;
const form = $<HTMLFormElement>('#text-form')!;
let previewUrl: string | null = null;

async function refreshPreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = await getImageUrl('banner');
  preview.src = previewUrl ?? DEFAULT_BANNER;
}

function fillTexts() {
  for (const key of TEXT_KEYS) form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${key}"]`)!.value = getText(key) ?? '';
}

function setFileError(message: string | null) {
  $('#banner-error')?.remove();
  fileInput.classList.toggle('is-invalid', Boolean(message));
  if (!message) {
    fileInput.removeAttribute('aria-invalid');
    fileInput.setAttribute('aria-describedby', 'banner-help');
    return;
  }
  const feedback = document.createElement('div');
  feedback.className = 'invalid-feedback';
  feedback.id = 'banner-error';
  feedback.textContent = message;
  fileInput.insertAdjacentElement('afterend', feedback);
  fileInput.setAttribute('aria-invalid', 'true');
  fileInput.setAttribute('aria-describedby', 'banner-error banner-help');
}

async function useFile(file: File | undefined) {
  if (!file) return;
  const error = await validateImage(file);
  setFileError(error);
  if (error) {
    toast(error, 'danger');
    fileInput.value = '';
    return;
  }
  try {
    await saveImage('banner', file);
    await refreshPreview();
    toast('Foto banner diperbarui.');
  } catch (err) {
    showError(err);
  }
  fileInput.value = '';
}

fileInput.addEventListener('change', () => void useFile(fileInput.files?.[0]));

drop.addEventListener('dragenter', (e) => {
  e.preventDefault();
  drop.classList.add('drag');
});
drop.addEventListener('dragover', (e) => e.preventDefault());
drop.addEventListener('dragleave', (e) => {
  if (!drop.contains(e.relatedTarget as Node | null)) drop.classList.remove('drag');
});
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  drop.classList.remove('drag');
  void useFile(e.dataTransfer?.files[0]);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await withLoading($<HTMLButtonElement>('#text-submit'), async () => {
    try {
      for (const key of TEXT_KEYS) saveText(key, form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${key}"]`)!.value);
      fillTexts();
      toast('Teks banner disimpan.');
    } catch (error) {
      showError(error);
    }
  });
});

$('#site-reset')!.addEventListener('click', async (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  const ok = await confirmDialog({
    title: 'Kembalikan ke bawaan?',
    message: 'Foto dan teks banner yang Anda ubah di browser ini akan dihapus, lalu tampilan bawaan dipakai lagi.',
    confirmText: 'Kembalikan',
  });
  if (!ok) return;
  await withLoading(button, async () => {
    await resetOverrides();
    setFileError(null);
    fillTexts();
    await refreshPreview();
    toast('Tampilan dikembalikan ke bawaan.');
  });
});

fillTexts();
await refreshPreview();

// Stop the browser from opening an image that is dropped outside the dropzone.
for (const type of ['dragover', 'drop'] as const) document.addEventListener(type, (e) => e.preventDefault());
