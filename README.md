# Arunix website with catalogue admin

Deploy the project from this folder using a Netlify build connected to a Git repository, or use Netlify CLI with `netlify deploy --build --prod`. Set the two environment variables before testing the admin panel. Uploading only the public folder deploys the pages without the server functions.

- `ARUNIX_ADMIN_PASSWORD` — choose a unique password of at least 16 characters.
- `ARUNIX_SESSION_SECRET` — choose a separate randomly generated value of at least 32 characters.

Configure both in Netlify environment variables, scoped to Functions. Keep them out of source and chats.

After deployment, open /admin.html and sign in. Choose a product or Add a new product, edit the details, then Save to storefront. The storefront reads from Netlify Blobs. An image upload is resized in the browser before saving. Your catalogue remains available across deployments of the same Netlify project.

Before connecting the domain, test an edit and verify it in a fresh storefront tab. Submit test product orders, school enquiries and website enquiries on the new hostname and verify receipt in the Arunix Gmail inbox.
